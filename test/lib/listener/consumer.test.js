'use strict';

const { describe, it, before, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');

const Promise = require('bluebird');

const Consumer = require('../../../lib/listener/consumer');

const QUEUE = 'seneca.role:create';

describe('On consumer module', function() {
  describe('the factory function', function() {
    it('should be a function', function() {
      assert.equal(typeof Consumer, 'function');
    });

    it('should create a new Consumer', function() {
      const consumer = Consumer({});
      assert.equal(Object.prototype.toString.call(consumer), '[object Object]');
      assert.equal(typeof consumer.consume, 'function');
    });

    it('should throw if no channel is provided', function() {
      assert.throws(
        () => Consumer(),
        err => err instanceof TypeError && /provided/.test(err.message)
      );
    });
  });

  describe('the consume() method', function() {
    const channel = {
      consume: () => Promise.resolve()
    };

    before(function() {
      // Create spies for channel methods
      mock.method(channel, 'consume');
    });

    afterEach(function() {
      // Reset the state of the stub functions
      channel.consume.mock.resetCalls();
    });

    it('should return a Promise', function() {
      const consumer = Consumer(channel);
      assert.ok(consumer.consume() instanceof Promise);
    });

    it('should start consuming using the given options', function() {
      const consumer = Consumer(channel);
      consumer.consume(QUEUE, { noAck: true });

      assert.equal(channel.consume.mock.callCount(), 1);
      const args = channel.consume.mock.calls[0].arguments;
      assert.ok(args.length >= 3);
      assert.equal(args[0], QUEUE);
      assert.equal(typeof args[1], 'function');
      assert.ok(args[2] !== null && args[2] !== undefined);
      assert.ok('noAck' in args[2]);
      assert.equal(args[2].noAck, true);
    });

    it('should start consuming from given queue on the channel', function() {
      const consumer = Consumer(channel);
      consumer.consume(QUEUE);

      assert.equal(channel.consume.mock.callCount(), 1);
      const args = channel.consume.mock.calls[0].arguments;
      assert.ok(args.length >= 2);
      assert.equal(args[0], QUEUE);
      assert.equal(typeof args[1], 'function');
    });

    it('should consume from the queue given at creation time if not provided', function() {
      const consumer = Consumer(channel, {
        queue: QUEUE
      });
      consumer.consume();

      assert.equal(channel.consume.mock.callCount(), 1);
      const args = channel.consume.mock.calls[0].arguments;
      assert.ok(args.length >= 2);
      assert.equal(args[0], QUEUE);
      assert.equal(typeof args[1], 'function');
    });
  });

  describe('the onMessage() function', function() {
    it('should call a message handler function on receiving a valid message', function(t, done) {
      const message = {
        content: JSON.stringify({ foo: 'bar' }),
        properties: {
          correlationId: 'bf6c362d-ca8b-4fa6-b052-2bb462e1b7b5',
          replyTo: 'reply.queue'
        }
      };

      const channel = {
        ack: Function.prototype,
        consume: (queue, handler) =>
          Promise.resolve().then(() => handler(message))
      };

      const messageHandler = mock.fn();
      const consumer = Consumer(channel, { messageHandler });
      consumer
        .consume()
        .then(function() {
          assert.equal(messageHandler.mock.callCount(), 1);
          const args = messageHandler.mock.calls[0].arguments;
          assert.ok(args.length >= 2);
          assert.equal(args[0], message.content);
          assert.equal(typeof args[1], 'function');
        })
        .asCallback(done);
    });

    it('should reject a message if the message handler throws an error', function(t, done) {
      const message = {
        content: JSON.stringify({ foo: 'bar' }),
        properties: {
          correlationId: 'bf6c362d-ca8b-4fa6-b052-2bb462e1b7b5',
          replyTo: 'reply.queue'
        }
      };

      const channel = {
        nack: Function.prototype,
        consume: (queue, handler) =>
          Promise.resolve().then(() => handler(message))
      };

      const messageHandler = function() {
        throw new Error();
      };

      const nack = mock.method(channel, 'nack');
      const consumer = Consumer(channel, { messageHandler });
      consumer
        .consume()
        .then(function() {
          assert.equal(nack.mock.callCount(), 1);
          assert.deepEqual(nack.mock.calls[0].arguments.slice(0, 3), [
            message,
            false,
            false
          ]);
        })
        .asCallback(done);
    });

    it('should reject a message if no content is defined', function(t, done) {
      const message = {
        properties: {
          correlationId: 'bf6c362d-ca8b-4fa6-b052-2bb462e1b7b5',
          replyTo: 'reply.queue'
        }
      };

      const channel = {
        consume: (queue, handler) =>
          Promise.resolve().then(() => handler(message)),
        nack: () => Promise.resolve()
      };

      // Create spies for channel methods
      mock.method(channel, 'nack');

      const messageHandler = mock.fn();
      const consumer = Consumer(channel, { messageHandler });
      consumer
        .consume()
        .then(function() {
          assert.equal(messageHandler.mock.callCount(), 0);
          assert.equal(channel.nack.mock.callCount(), 1);
          assert.deepEqual(channel.nack.mock.calls[0].arguments.slice(0, 3), [
            message,
            false,
            false
          ]);
        })
        .asCallback(done);
    });

    it('should reject a message if `replyTo` property is defined', function(t, done) {
      const message = {
        content: JSON.stringify({ foo: 'bar' }),
        properties: {
          correlationId: 'bf6c362d-ca8b-4fa6-b052-2bb462e1b7b5'
        }
      };

      const channel = {
        consume: (queue, handler) =>
          Promise.resolve().then(() => handler(message)),
        nack: () => Promise.resolve()
      };

      // Create spies for channel methods
      mock.method(channel, 'nack');

      const messageHandler = mock.fn();
      const consumer = Consumer(channel, { messageHandler });
      consumer
        .consume()
        .then(function() {
          assert.equal(messageHandler.mock.callCount(), 0);
          assert.equal(channel.nack.mock.callCount(), 1);
          assert.deepEqual(channel.nack.mock.calls[0].arguments.slice(0, 3), [
            message,
            false,
            false
          ]);
        })
        .asCallback(done);
    });
  });
});
