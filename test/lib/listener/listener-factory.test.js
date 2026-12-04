'use strict';

const { describe, it, before, after, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');

const Promise = require('bluebird');

// use the default options
const DEFAULT_OPTIONS = require('../../../defaults').amqp;
const seneca = require('seneca')()
  .quiet()
  .use('@seneca/transport');
const Listener = require('../../../lib/listener/listener-factory');

describe('On listener-factory module', function() {
  const channel = {
    on: Function.prototype,
    consume: () => Promise.resolve()
  };

  const options = {
    exchange: 'seneca.topic',
    queue: 'seneca.role:create',
    ch: channel,
    options: DEFAULT_OPTIONS
  };

  before(function(t, done) {
    seneca.ready(() => done());
  });

  after(function() {
    seneca.close();
  });

  describe('the factory function', function() {
    it('should be a function', function() {
      assert.equal(typeof Listener, 'function');
    });

    it('should create a Listener object with a `listen` method', function() {
      var listener = Listener(seneca, options);
      assert.equal(Object.prototype.toString.call(listener), '[object Object]');
      assert.ok('listen' in listener);
    });
  });

  describe('the Listener#listen() function', function() {
    before(function() {
      mock.method(channel, 'consume');
    });

    afterEach(function() {
      // Reset the state of the spy functions
      channel.consume.mock.resetCalls();
    });

    it('should return a Promise', function() {
      var listener = Listener(seneca, options);
      assert.ok(listener.listen() instanceof Promise);
    });

    it('should start consuming messages from a queue', function(t, done) {
      var listener = Listener(seneca, options);
      listener
        .listen()
        .then(() => {
          assert.equal(channel.consume.mock.callCount(), 1);
          const args = channel.consume.mock.calls[0].arguments;
          assert.ok(args.length >= 2);
          assert.equal(args[0], options.queue);
          assert.equal(typeof args[1], 'function');
        })
        .asCallback(done);
    });
  });

  describe('the handleMessage() function', function() {
    const transportUtils = {
      handle_request: Function.prototype,
      parseJSON: (seneca, type, msg) => JSON.parse(msg),
      stringifyJSON: (seneca, type, msg) => JSON.stringify(msg)
    };

    const message = {
      content: JSON.stringify({ foo: 'bar' }),
      properties: {
        correlationId: 'bf6c362d-ca8b-4fa6-b052-2bb462e1b7b5',
        replyTo: 'reply.queue'
      }
    };

    const channel = {
      consume: (queue, handler) =>
        Promise.resolve().then(() => handler(message)),
      sendToQueue: () => Promise.resolve(),
      ack: Function.prototype
    };

    const options = {
      exchange: 'seneca.topic',
      queue: 'seneca.role:create',
      ch: channel,
      options: DEFAULT_OPTIONS
    };

    before(function() {
      // Stub the `channel#consume()` method to make it call the message
      // handler function as if a new message had just arrived to the queue
      mock.method(channel, 'consume');
      mock.method(channel, 'sendToQueue');
      mock.method(channel, 'ack');

      mock.method(seneca, 'export', name =>
        name === 'transport/utils' ? transportUtils : undefined
      );
    });

    afterEach(function() {
      channel.consume.mock.resetCalls();
      channel.sendToQueue.mock.resetCalls();
      channel.ack.mock.resetCalls();
      transportUtils['handle_request'].mock.restore();
    });

    it('should handle the request when a message is consumed', function(t, done) {
      var handleRequest = mock.method(transportUtils, 'handle_request');

      var listener = Listener(seneca, options);
      listener
        .listen()
        .then(() => {
          assert.equal(handleRequest.mock.callCount(), 1);
          const args = handleRequest.mock.calls[0].arguments;
          assert.ok(args.length >= 4);
          // A delegate of the root instance that does not mark messages
          // fatal$, so that a failing action is replied to, not fatal.
          const actor = args[0];
          assert.ok(
            actor.root === seneca.root &&
              'function' === typeof actor.act &&
              !(actor.fixedmsg || {}).fatal$
          );
          assert.deepEqual(args[1], { foo: 'bar' });
          assert.deepEqual(args[2], DEFAULT_OPTIONS);
          assert.equal(typeof args[3], 'function');
        })
        .asCallback(done);
    });

    it('should reply to the `replyTo` queue with the response from a Seneca act', function(t, done) {
      var reply = { foo: 'bar' };

      mock.method(
        transportUtils,
        'handle_request',
        (seneca, data, options, cb) => cb(reply)
      );

      var listener = Listener(seneca, options);
      listener
        .listen()
        .then(() => {
          // Should send response to `replyTo` queue
          assert.equal(channel.sendToQueue.mock.callCount(), 1);
          assert.deepEqual(
            channel.sendToQueue.mock.calls[0].arguments.slice(0, 3),
            [
              message.properties.replyTo,
              Buffer.from(JSON.stringify(reply)),
              {
                correlationId: message.properties.correlationId
              }
            ]
          );

          // Should acknowledge the message on the channel
          assert.equal(channel.ack.mock.callCount(), 1);
          assert.deepEqual(channel.ack.mock.calls[0].arguments.slice(0, 1), [
            message
          ]);
        })
        .asCallback(done);
    });

    it('should not reply to the `replyTo` queue if response is falsy', function(t, done) {
      // Could be any "falsy" value
      var reply = false;

      mock.method(
        transportUtils,
        'handle_request',
        (seneca, data, options, cb) => cb(reply)
      );

      var listener = Listener(seneca, options);
      listener
        .listen()
        .then(() => {
          // Should not send response to `replyTo` queue
          assert.notEqual(channel.sendToQueue.mock.callCount(), 1);

          // Should acknowledge the message on the channel
          assert.equal(channel.ack.mock.callCount(), 1);
        })
        .asCallback(done);
    });
  });
});
