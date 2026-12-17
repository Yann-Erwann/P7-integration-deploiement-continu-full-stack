FROM node:20.20.2-bookworm-slim@sha256:2cf067cfed83d5ea958367df9f966191a942351a2df77d6f0193e162b5febfc0 AS front-build
WORKDIR /src
COPY front/package.json front/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-audit --no-fund
COPY front/ ./
RUN npm run build

FROM eclipse-temurin:21-jdk-alpine@sha256:c07bb82e004a166b5d3d63b84ad70e2e822f228505e2e0c0b8dfdc2890d22f13 AS back-build
WORKDIR /src
COPY back/ ./
RUN --mount=type=cache,target=/root/.gradle \
    sh gradlew --no-daemon test bootJar && cp build/libs/*.jar /src/microcrm.jar

FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS front
ENV XDG_CONFIG_HOME=/tmp/config XDG_DATA_HOME=/tmp/data
COPY --from=front-build /src/dist/microcrm/browser/ /app/front/
COPY misc/docker/Caddyfile /etc/caddy/Caddyfile
USER 10001:10001
EXPOSE 80
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile"]

FROM eclipse-temurin:21-jre-alpine@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70 AS back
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
