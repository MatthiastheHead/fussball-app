import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { selectGeneratorPlayers } from './teamGeneratorUtils.js';
import { selectReportPlayers } from './trainingUtils.js';

// Synthetic 1x1 PNG; no personal images or names belong in the repository.
const original = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0c0AAAAASUVORK5CYII=';
const player = {name:'Test Person',photo:original};
test('shared avatar uses the unaltered roster photo, never an external URL', async () => {
  const server = await createServer({configFile:false,server:{middlewareMode:true,ws:false},appType:'custom'});
  try {
    const {default: PlayerAvatar} = await server.ssrLoadModule('/src/PlayerAvatar.jsx');
    const render = p => renderToStaticMarkup(React.createElement(PlayerAvatar,{player:p}));
    assert.match(render(player), /class="squad-avatar /);
    assert.ok(render(player).includes('src="' + original + '"'));
    assert.match(render({name:'Test Person'}), /squad-avatar-fallback[^>]*>TP</);
    assert.doesNotMatch(render({name:'Test Person',photo:'https://example.invalid/photo.jpg'}), /<img/);
  } finally { await server.close(); }
});
test('training and generator selectors preserve the single original roster portrait', () => {
  assert.strictEqual(selectGeneratorPlayers([player])[0],player);
  assert.strictEqual(selectReportPlayers([player])[0],player);
});
