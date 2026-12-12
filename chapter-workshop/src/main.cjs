'use strict';
const readline = require('node:readline');
const {audit, compose} = require('./core.cjs');
const handlers = {'tools.audit': audit, 'tools.compose': compose};
const lines = readline.createInterface({input: process.stdin, crlfDelay: Infinity});
lines.on('line', line => {
  let request;
  try { request = JSON.parse(line); }
  catch { process.stdout.write(JSON.stringify({jsonrpc:'2.0', id:null, error:{code:-32700, message:'Invalid JSON'}}) + '\n'); return; }
  if (!request || typeof request !== 'object' || request.id === undefined || !request.method) return;
  try {
    if (!['tool.invoke', 'ui.invoke'].includes(request.method)) throw new Error('不支持的方法');
    const {handler, args = {}} = request.params || {};
    if (!Object.prototype.hasOwnProperty.call(handlers, handler)) throw new Error('未知 handler');
    const result = handlers[handler](args);
    process.stdout.write(JSON.stringify({jsonrpc:'2.0', id:request.id, result}) + '\n');
  } catch (error) {
    process.stdout.write(JSON.stringify({jsonrpc:'2.0', id:request.id, error:{code:'PLUGIN_ERROR', message:error.message}}) + '\n');
  }
});
