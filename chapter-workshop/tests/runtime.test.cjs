'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname,'..');

test('runtime handles tool.invoke and ui.invoke over NDJSON', async () => {
  const child = spawn(process.execPath,[path.join(root,'src/main.cjs')],{cwd:root,stdio:['pipe','pipe','pipe']});
  const responses = [];
  let output = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data',chunk => {
    output += chunk;
    let newline;
    while ((newline = output.indexOf('\n')) >= 0) {
      const line = output.slice(0,newline);
      output = output.slice(newline + 1);
      if (line.trim()) responses.push(JSON.parse(line));
    }
  });
  const send = request => child.stdin.write(JSON.stringify(request) + '\n');
  send({jsonrpc:'2.0',id:1,method:'tool.invoke',params:{handler:'tools.audit',args:{text:'她停下脚步。'}}});
  send({jsonrpc:'2.0',id:2,method:'ui.invoke',params:{handler:'tools.compose',args:{mode:'idea',task:'写一个失物招领故事'}}});
  send({jsonrpc:'2.0',id:3,method:'ui.invoke',params:{handler:'missing',args:{}}});
  const end = Date.now() + 3000;
  while (responses.length < 3 && Date.now() < end) await new Promise(resolve => setTimeout(resolve,10));
  child.kill();
  assert.equal(responses.length,3);
  assert.equal(responses[0].id,1);
  assert.ok(responses[0].result.stats);
  assert.equal(responses[1].id,2);
  assert.equal(responses[1].result.mode,'idea');
  assert.equal(responses[2].id,3);
  assert.equal(responses[2].error.code,'PLUGIN_ERROR');
});
