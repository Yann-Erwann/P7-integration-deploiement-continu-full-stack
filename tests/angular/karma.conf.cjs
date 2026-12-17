const path = require('node:path');

module.exports = config => {
  require('../../front/karma.conf.js')(config);
  config.basePath = '../../front';
  config.plugins.push(require('karma-junit-reporter'));
  config.reporters = ['progress', 'junit'];
  config.junitReporter = {
    outputDir: 'test-results',
    outputFile: 'jasmine.xml',
    useBrowserName: false,
  };
  config.coverageReporter.reporters.push({
    type: 'lcovonly',
    projectRoot: path.resolve(__dirname, '../..'),
  });
};
