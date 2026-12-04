'use strict';

const { describe, it, before, after, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');

const Promise = require('bluebird');

const DEFAULT_OPTIONS = require('../../../defaults').amqp;
const amqputil = require('../../../lib/listener/listener-util');
const seneca = require('seneca')()
  .quiet()
  .use('@seneca/transport');
const listener = require('../../../lib/listener');

describe('On listener module', function() {
  let channel = {
    assertQueue: queue =>
      Promise.resolve({
        queue
      }),
    assertExchange: exchange =>
      Promise.resolve({
        exchange
      }),
    consume: () => Promise.resolve(),
    publish: () => Promise.resolve(),
    bindQueue: () => Promise.resolve(),
    sendToQueue: () => Promise.resolve(),
    ack: Function.prototype,
    nack: Function.prototype,
    prefetch: Function.prototype,
    on: Function.prototype
  };

  let options = {
    ch: channel,
    options: DEFAULT_OPTIONS
  };

  before(function() {
    // Add some `pin` to the options to be used in queue name creation
    DEFAULT_OPTIONS.pin = 'role:entity,cmd:create';

    // Create spies for channel methods
    mock.method(channel, 'assertQueue');
    mock.method(channel, 'assertExchange');
    mock.method(channel, 'prefetch');
    mock.method(channel, 'bindQueue');
  });

  before(function(t, done) {
    seneca.ready(() => done());
  });

  after(function() {
    seneca.close();
  });

  describe('the setup() function', function() {
    afterEach(function() {
      // Reset the state of the stub functions
      channel.assertQueue.mock.resetCalls();
      channel.assertExchange.mock.resetCalls();
      channel.prefetch.mock.resetCalls();
      channel.bindQueue.mock.resetCalls();
    });

    it('should return a Promise', function() {
      assert.ok(
        listener.setup(seneca, options, Function.prototype) instanceof Promise
      );
    });

    it('should resolve to a new Listener instance', function(t, done) {
      listener
        .setup(seneca, options, Function.prototype)
        .then(li => {
          assert.equal(Object.prototype.toString.call(li), '[object Object]');
          assert.ok('listen' in li);
        })
        .asCallback(done);
    });

    it('should have started the new listener', function(t, done) {
      listener
        .setup(seneca, options, Function.prototype)
        .then(li => {
          assert.equal(li.started, true);
        })
        .asCallback(done);
    });

    it('should set the prefetch value on the channel', function(t, done) {
      listener
        .setup(seneca, options, Function.prototype)
        .then(() => {
          assert.equal(channel.prefetch.mock.callCount(), 1);
          assert.deepEqual(
            channel.prefetch.mock.calls[0].arguments.slice(0, 1),
            [DEFAULT_OPTIONS.listener.channel.prefetch]
          );
        })
        .asCallback(done);
    });

    it('should declare the exchange on the channel', function(t, done) {
      listener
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
      listener
        .setup(seneca, options, Function.prototype)
        .then(() => {
          var queueOptions = DEFAULT_OPTIONS.listener.queues;
          var queueName = amqputil.resolveListenQueue(
            {
              role: 'entity',
              cmd: 'create'
            },
            queueOptions
          );
          assert.equal(channel.assertQueue.mock.callCount(), 1);
          assert.deepEqual(
            channel.assertQueue.mock.calls[0].arguments.slice(0, 2),
            [queueName, queueOptions.options]
          );
        })
        .asCallback(done);
    });

    it('should bind the queue to the exchange', function(t, done) {
      listener
        .setup(seneca, options, Function.prototype)
        .then(() => {
          var queueOptions = DEFAULT_OPTIONS.listener.queues;
          var queueName = amqputil.resolveListenQueue(
            {
              role: 'entity',
              cmd: 'create'
            },
            queueOptions
          );
          assert.equal(channel.bindQueue.mock.callCount(), 1);
          assert.deepEqual(
            channel.bindQueue.mock.calls[0].arguments.slice(0, 2),
            [queueName, DEFAULT_OPTIONS.exchange.name]
          );
        })
        .asCallback(done);
    });
  });
});
