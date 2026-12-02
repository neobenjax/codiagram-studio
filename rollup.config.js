import terser from '@rollup/plugin-terser';
import nodeResolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import json from '@rollup/plugin-json';
import replace from '@rollup/plugin-replace';
import license from 'rollup-plugin-license';

import {
  readFileSync
} from 'fs';

import pkg from './package.json';

const outputDir = 'dist';

const distros = [
  {
    input: 'Viewer',
    output: 'bpmn-viewer',
    name: 'BpmnJS'
  },
  {
    input: 'NavigatedViewer',
    output: 'bpmn-navigated-viewer',
    name: 'BpmnJS'
  },
  {
    input: 'Modeler',
    output: 'bpmn-modeler',
    name: 'BpmnJS'
  },
  {
    input: 'story-map/index',
    output: 'story-map',
    name: 'StoryMapJS',
    exports: 'named'
  },
  {
    input: 'flow-diagram/index',
    output: 'flow-diagram',
    name: 'FlowDiagramJS',
    exports: 'named'
  }
];

const configs = distros.reduce(function(configs, distro) {
  const {
    input,
    output,
    name,
    exports: exportMode
  } = distro;

  const outputExtra = exportMode ? { exports: exportMode } : {};

  return [
    ...configs,
    {
      input: `./lib/${input}.js`,
      output: {
        name,
        file: `${outputDir}/${output}.development.js`,
        format: 'umd',
        ...outputExtra
      },
      plugins: pgl([
        banner(output)
      ], 'development')
    },
    {
      input: `./lib/${input}.js`,
      output: {
        name,
        file: `${outputDir}/${output}.production.min.js`,
        format: 'umd',
        ...outputExtra
      },
      plugins: pgl([
        banner(output, true),
        terser({
          output: {
            comments: /license|@preserve/
          }
        })
      ], 'production')
    }
  ];
}, []);

export default configs;


// helpers //////////////////////

function banner(bundleName, minified) {

  const bannerName = (
    minified
      ? 'banner-min'
      : 'banner'
  );

  const bannerTemplate = readFileSync(`${__dirname}/resources/${bannerName}.txt`, 'utf8');

  const banner = processTemplate(bannerTemplate, {
    version: pkg.version,
    date: today(),
    name: bundleName
  });

  return license({
    banner
  });
}

function pgl(plugins = [], env = 'production') {
  return [
    replace({
      preventAssignment: true,
      'process.env.NODE_ENV': JSON.stringify(env)
    }),
    nodeResolve(),
    commonjs(),
    json(),
    ...plugins
  ];
}

function pad(n) {
  if (n < 10) {
    return '0' + n;
  } else {
    return n;
  }
}

function today() {
  const d = new Date();

  return [
    d.getFullYear(),
    pad(d.getMonth() + 1),
    pad(d.getDate())
  ].join('-');
}

function processTemplate(str, args) {
  return str.replace(/\{\{\s*([^\s]+)\s*\}\}/g, function(_, n) {

    var replacement = args[n];

    if (!replacement) {
      throw new Error(`unknown template {{ ${ n } }}`);
    }

    return replacement;
  });
}