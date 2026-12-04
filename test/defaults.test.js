'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const defaults = require('../defaults');

// The shape that test/defaults.schema.json described: each path is
// required and has this JSON schema type. Other properties are allowed.
const SHAPE = {
  amqp: 'object',
  'amqp.url': 'string',
  'amqp.type': 'string',
  'amqp.exchange': 'object',
  'amqp.exchange.type': 'string',
  'amqp.exchange.name': 'string',
  'amqp.exchange.options': 'object',
  'amqp.exchange.options.durable': 'boolean',
  'amqp.exchange.options.autoDelete': 'boolean',
  'amqp.listener': 'object',
  'amqp.listener.channel': 'object',
  'amqp.listener.channel.prefetch': 'integer',
  'amqp.listener.queues': 'object',
  'amqp.listener.queues.prefix': 'string',
  'amqp.listener.queues.separator': 'string',
  'amqp.listener.queues.options': 'object',
  'amqp.listener.queues.options.durable': 'boolean',
  'amqp.client': 'object',
  'amqp.client.channel': 'object',
  'amqp.client.channel.prefetch': 'integer',
  'amqp.client.queues': 'object',
  'amqp.client.queues.prefix': 'string',
  'amqp.client.queues.separator': 'string',
  'amqp.client.queues.options': 'object',
  'amqp.client.queues.options.exclusive': 'boolean',
  'amqp.client.queues.options.autoDelete': 'boolean'
};

// The JSON schema meaning of each type name.
const IS_TYPE = {
  object: v => v !== null && typeof v === 'object' && !Array.isArray(v),
  string: v => typeof v === 'string',
  boolean: v => typeof v === 'boolean',
  integer: v => Number.isInteger(v)
};

describe('Verify completeness of the default configuration options', function() {
  it('should conform to the specified JSON schema', function() {
    assert.ok(IS_TYPE.object(defaults));
    Object.keys(SHAPE).forEach(path => {
      const keys = path.split('.');
      const parent = keys
        .slice(0, -1)
        .reduce((value, key) => value[key], defaults);
      const key = keys[keys.length - 1];
      assert.notEqual(parent[key], undefined, path + ' is required');
      assert.ok(IS_TYPE[SHAPE[path]](parent[key]), path + ' is ' + SHAPE[path]);
    });
  });
});
