'use strict';

const { describe, it, before, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');

const Promise = require('bluebird');

const deadLetter = require('../../../lib/common/dead-letter');
const DEFAULT_OPTIONS = {
  queue: {
    name: 'seneca.dlq'
  },
  exchange: {
    type: 'topic',
    name: 'seneca.dlx',
    options: {
      durable: true,
      autoDelete: false
    }
  }
};

describe('On dead-letter module', function() {
  let channel = {
    assertQueue: queue => Promise.resolve({ queue }),
    assertExchange: exchange => Promise.resolve({ exchange }),
    bindQueue: () => Promise.resolve()
  };

  before(function() {
    // Create spies for channel methods
    mock.method(channel, 'assertQueue');
    mock.method(channel, 'assertExchange');
    mock.method(channel, 'bindQueue');
  });

  afterEach(function() {
    // Reset the state of the stub functions
    channel.assertQueue.mock.resetCalls();
    channel.assertExchange.mock.resetCalls();
    channel.bindQueue.mock.resetCalls();
  });

  describe('the declareDeadLetter() function', function() {
    it('should return a Promise', function() {
      assert.ok(deadLetter.declareDeadLetter() instanceof Promise);
    });

    it('should avoid any declarations if `options.queue` is not present', function(t, done) {
      var options = {
        exchange: {}
      };
      deadLetter
        .declareDeadLetter(channel, options)
        .then(() => {
          assert.equal(channel.assertQueue.mock.callCount(), 0);
          assert.equal(channel.assertExchange.mock.callCount(), 0);
        })
        .asCallback(done);
    });

    it('should avoid any declarations if `options.exchange` is not present', function(t, done) {
      var options = {
        queue: {}
      };
      deadLetter
        .declareDeadLetter(channel, options)
        .then(() => {
          assert.equal(channel.assertQueue.mock.callCount(), 0);
          assert.equal(channel.assertExchange.mock.callCount(), 0);
        })
        .asCallback(done);
    });

    it('should avoid any declaration if `channel` is null', function(t, done) {
      deadLetter
        .declareDeadLetter(null, DEFAULT_OPTIONS)
        .then(() => {
          assert.equal(channel.assertQueue.mock.callCount(), 0);
          assert.equal(channel.assertExchange.mock.callCount(), 0);
        })
        .asCallback(done);
    });

    it('should declare a dead letter exchange', function(t, done) {
      deadLetter
        .declareDeadLetter(channel, DEFAULT_OPTIONS)
        .then(() => {
          var opt = DEFAULT_OPTIONS.exchange;
          assert.equal(channel.assertExchange.mock.callCount(), 1);
          assert.deepEqual(channel.assertExchange.mock.calls[0].arguments, [
            opt.name,
            opt.type,
            opt.options
          ]);
        })
        .asCallback(done);
    });

    it('should declare a dead letter queue', function(t, done) {
      deadLetter
        .declareDeadLetter(channel, DEFAULT_OPTIONS)
        .then(() => {
          var opt = DEFAULT_OPTIONS.queue;
          assert.equal(channel.assertQueue.mock.callCount(), 1);
          assert.deepEqual(channel.assertQueue.mock.calls[0].arguments, [
            opt.name,
            opt.options
          ]);
        })
        .asCallback(done);
    });

    it('should bind dead letter queue and exchange with "#" as routing key', function(t, done) {
      deadLetter
        .declareDeadLetter(channel, DEFAULT_OPTIONS)
        .then(() => {
          assert.equal(channel.bindQueue.mock.callCount(), 1);
          assert.deepEqual(channel.bindQueue.mock.calls[0].arguments, [
            DEFAULT_OPTIONS.queue.name,
            DEFAULT_OPTIONS.exchange.name,
            '#'
          ]);
        })
        .asCallback(done);
    });

    it('should resolve to an object containing `dlq`, `dlx` and `rk` props', function(t, done) {
      deadLetter
        .declareDeadLetter(channel, DEFAULT_OPTIONS)
        .then(dl => {
          // Match `dlq` property to `options.queue.name`
          assert.ok('dlq' in dl);
          assert.equal(dl.dlq, DEFAULT_OPTIONS.queue.name);
          // Match `dlx` property to `options.exchange.name`
          assert.ok('dlx' in dl);
          assert.equal(dl.dlx, DEFAULT_OPTIONS.exchange.name);
          // Match 'rk' property to '#'
          assert.ok('rk' in dl);
          assert.equal(dl.rk, '#');
        })
        .asCallback(done);
    });
  });
});
