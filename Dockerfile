FROM node:22.23.5-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS front-build
WORKDIR /src
COPY front/package.json front/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-audit --no-fund
COPY front/ ./
RUN npm run build

FROM eclipse-temurin:21-jdk-alpine@sha256:c07bb82e004a166b5d3d63b84ad70e2e822f228505e2e0c0b8dfdc2890d22f13 AS back-build
WORKDIR /src
COPY back/ ./
RUN --mount=type=cache,target=/root/.gradle \
    sh gradlew --no-daemon bootJar && cp build/libs/*.jar /src/microcrm.jar

# L'image Caddy 2.11.9 embarque encore go-jose v3. Smallstep 0.31 utilise v4.
FROM golang:1.27-alpine@sha256:8a75a689dd0c842764e6df05ff6d8a06fd2c2824f3668352f747bef28e6b39fa AS caddy-build
WORKDIR /src
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    go mod init microcrm.local/caddy && \
    go get github.com/caddyserver/caddy/v2/cmd/caddy@v2.11.9 \
           github.com/smallstep/certificates@v0.31.0 go.step.sm/crypto@v0.96.1 \
           github.com/klauspost/compress@v1.21.0 \
           golang.org/x/net@v0.65.0 golang.org/x/crypto@v0.62.0 \
           go.opentelemetry.io/otel/sdk@v1.48.0 go.opentelemetry.io/otel/sdk/log@v1.48.0 && \
    go mod verify && \
    CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /src/caddy github.com/caddyserver/caddy/v2/cmd/caddy

FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS front
RUN apk --no-cache upgrade
ENV XDG_CONFIG_HOME=/tmp/config XDG_DATA_HOME=/tmp/data
COPY --from=caddy-build /src/caddy /usr/bin/caddy
COPY --from=front-build /src/dist/microcrm/browser/ /app/front/
COPY misc/docker/Caddyfile /etc/caddy/Caddyfile
USER 10001:10001
EXPOSE 80
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile"]

FROM eclipse-temurin:21-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70 AS back
RUN apk --no-cache upgrade
WORKDIR /app
COPY --from=back-build /src/microcrm.jar ./microcrm.jar
USER 10001:10001
EXPOSE 8080
CMD ["java", "-jar", "/app/microcrm.jar"]

# Variante tout-en-un du projet initial. Compose cible front et back séparément.
FROM back AS standalone
USER root
RUN apk add --no-cache supervisor
ENV XDG_CONFIG_HOME=/tmp/config XDG_DATA_HOME=/tmp/data
COPY --from=front /usr/bin/caddy /usr/bin/caddy
COPY --from=front /app/front/ /app/front/
COPY misc/docker/Caddyfile /etc/caddy/Caddyfile
COPY misc/docker/supervisor.ini /app/supervisor.ini
USER 10001:10001
EXPOSE 80
CMD ["/usr/bin/supervisord", "-c", "/app/supervisor.ini"]
