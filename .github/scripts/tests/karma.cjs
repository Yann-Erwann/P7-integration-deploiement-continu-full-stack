const fs = require('node:fs');
const path = require('node:path');

// Conserver les réglages du projet et ajouter les deux rapports attendus en CI.
module.exports = config => {
  const front = process.cwd();
  require(path.join(front, 'karma.conf.js'))(config);
  config.set({ basePath: front });
  config.coverageReporter.reporters.push({
    type: 'lcovonly',
    projectRoot: path.dirname(front)
  });

  function Results() {
    const cases = [];
    this.onSpecComplete = (_, result) => {
      const { suite, description, success, skipped } = result;
      cases.push({ suite, description, success, skipped });
    };
    this.onRunComplete = () => {
      fs.mkdirSync('reports', { recursive: true });
      fs.writeFileSync('reports/karma.json', JSON.stringify(cases, null, 2));
    };
  }
  config.plugins.push({ 'reporter:results': ['type', Results] });
  config.reporters.push('results');
};
