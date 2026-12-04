'use strict';

const { describe, it, before, after, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');

const Promise = require('bluebird');

// use the default options
const DEFAULT_OPTIONS = require('../../../defaults').amqp;
const seneca = require('seneca')()
  .quiet()
  .use('@seneca/transport');
const amqputil = require('../../../lib/client/client-util');
const client = require('../../../lib/client');

describe('On client module', function() {
  let channel = {
    assertQueue: queue => Promise.resolve({ queue }),
    assertExchange: exchange => Promise.resolve({ exchange }),
    consume: () => Promise.resolve(),
    publish: () => Promise.resolve(),
    prefetch: Function.prototype,
    on: Function.prototype
  };

  let options = {
    ch: channel,
    options: DEFAULT_OPTIONS
  };

  before(function(t, done) {
    // Wait for @seneca/transport to be registered
    seneca.ready(() => done());
  });

  after(function() {
    seneca.close();
  });

  before(function() {
    // Set some fixed id on queue options so generated name won't be random
    // and different each time resolveClientQueue() is called
    DEFAULT_OPTIONS.client.queues.id = 'foo';

    // Create spies for channel methods
    mock.method(channel, 'assertQueue');
    mock.method(channel, 'assertExchange');
    mock.method(channel, 'consume');
    mock.method(channel, 'publish');
    mock.method(channel, 'prefetch');
    mock.method(channel, 'on');
  });

  afterEach(function() {
    // Reset the state of the stub functions
    channel.assertQueue.mock.resetCalls();
    channel.assertExchange.mock.resetCalls();
    channel.consume.mock.resetCalls();
    channel.publish.mock.resetCalls();
    channel.prefetch.mock.resetCalls();
    channel.on.mock.resetCalls();
  });

  describe('the setup() function', function() {
    it('should return a Promise', function() {
      assert.ok(
        client.setup(seneca, options, Function.prototype) instanceof Promise
      );
    });

    it('should resolve to a new Client instance', function(t, done) {
      client
        .setup(seneca, options, Function.prototype)
        .then(cl => {
          assert.equal(Object.prototype.toString.call(cl), '[object Object]');
          assert.ok('start' in cl);
        })
        .asCallback(done);
    });

    it('should have started the new client', function(t, done) {
      client
        .setup(seneca, options, Function.prototype)
        .then(cl => assert.equal(cl.started, true))
        .asCallback(done);
    });

    it('should set the prefetch value on the channel', function(t, done) {
      client
        .setup(seneca, options, Function.prototype)
        .then(() => {
          assert.equal(channel.prefetch.mock.callCount(), 1);
          assert.deepEqual(
            channel.prefetch.mock.calls[0].arguments.slice(0, 1),
            [DEFAULT_OPTIONS.client.channel.prefetch]
          );
        })
        .asCallback(done);
    });

    it('should declare the exchange on the channel', function(t, done) {
      client
        .setup(seneca, options, Function.prototype)
        .then(() => {
          var ex = DEFAULT_OPTIONS.exchange;
          assert.equal(channel.assertExchange.mock.callCount(), 1);
          assert.deepEqual(
            channel.assertExchange.mock.calls[0].arguments.slice(0, 3),
            [ex.name, ex.type, ex.options]
          );
        })
        .asCallback(done);
    });

    it('should declare the queue on the channel', function(t, done) {
      client
        .setup(seneca, options, Function.prototype)
        .then(() => {
          var queueOptions = DEFAULT_OPTIONS.client.queues;
          var queueName = amqputil.resolveClientQueue(queueOptions);
          assert.equal(channel.assertQueue.mock.callCount(), 1);
          assert.deepEqual(
            channel.assertQueue.mock.calls[0].arguments.slice(0, 2),
            [queueName, queueOptions.options]
          );
        })
        .asCallback(done);
    });
  });
});
