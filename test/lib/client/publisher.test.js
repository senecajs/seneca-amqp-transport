'use strict';

const { describe, it, before, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');

const Promise = require('bluebird');

const Publisher = require('../../../lib/client/publisher');

const CORRELATION_ID = 'bf6c362d-ca8b-4fa6-b052-2bb462e1b7b5';
const EXCHANGE = 'seneca.topic';

// The fourth argument of channel#publish: defined, with the given
// property (own or inherited) deep equal to the given value.
function assertPublishOption(args, name, value) {
  assert.ok(args.length >= 4);
  assert.equal(typeof args[0], 'string');
  assert.equal(typeof args[1], 'string');
  assert.ok(args[2] !== null && args[2] !== undefined);
  assert.ok(args[3] !== null && args[3] !== undefined);
  assert.ok(name in args[3]);
  assert.deepEqual(args[3][name], value);
}

describe('On publisher module', function() {
  describe('the factory function', function() {
    it('should be a function', function() {
      assert.equal(typeof Publisher, 'function');
    });

    it('should create a new Publisher', function() {
      const pub = Publisher({});
      assert.equal(Object.prototype.toString.call(pub), '[object Object]');
      assert.equal(typeof pub.publish, 'function');
      assert.equal(typeof pub.awaitReply, 'function');
    });

    it('should throw if no channel is provided', function() {
      assert.throws(
        () => Publisher(),
        err => err instanceof TypeError && /provided/.test(err.message)
      );
    });
  });

  describe('the publish() method', function() {
    const channel = {
      publish: () => Promise.resolve()
    };

    before(function() {
      // Create spies for channel methods
      mock.method(channel, 'publish');
    });

    afterEach(function() {
      // Reset the state of the stub functions
      channel.publish.mock.resetCalls();
    });

    const message = JSON.stringify({ foo: 'bar' });
    const rk = 'foo.bar';

    it('should publish a valid message to the channel', function() {
      const pub = Publisher(channel);
      pub.publish(message, EXCHANGE, rk);

      assert.equal(channel.publish.mock.callCount(), 1);
      const args = channel.publish.mock.calls[0].arguments;
      assert.ok(args.length >= 3);
      assert.equal(typeof args[0], 'string');
      assert.equal(typeof args[1], 'string');
      assert.deepEqual(args[2], Buffer.from(message));
    });

    it('should publish to the given exchange and routing key', function() {
      const pub = Publisher(channel);
      pub.publish(message, EXCHANGE, rk);

      assert.equal(channel.publish.mock.callCount(), 1);
      assert.deepEqual(channel.publish.mock.calls[0].arguments.slice(0, 2), [
        EXCHANGE,
        rk
      ]);
    });

    it('should set the `replyTo` option', function(t, done) {
      const pub = Publisher(channel, { replyQueue: 'reply.queue' });
      pub
        .publish(message, EXCHANGE, rk)
        .then(function() {
          assert.equal(channel.publish.mock.callCount(), 1);
          assertPublishOption(
            channel.publish.mock.calls[0].arguments,
            'replyTo',
            'reply.queue'
          );
        })
        .asCallback(done);
    });

    it('should set the `correlationId` option', function(t, done) {
      const pub = Publisher(channel, { correlationId: CORRELATION_ID });
      pub
        .publish(message, EXCHANGE, rk)
        .then(function() {
          assert.equal(channel.publish.mock.callCount(), 1);
          assertPublishOption(
            channel.publish.mock.calls[0].arguments,
            'correlationId',
            CORRELATION_ID
          );
        })
        .asCallback(done);
    });

    it('should set channel#publish options', function(t, done) {
      const pub = Publisher(channel, { correlationId: CORRELATION_ID });
      pub
        .publish(message, EXCHANGE, rk, { persistent: true })
        .then(function() {
          assert.equal(channel.publish.mock.callCount(), 1);
          assertPublishOption(
            channel.publish.mock.calls[0].arguments,
            'persistent',
            true
          );
        })
        .asCallback(done);
    });
  });

  describe('the awaitReply() method', function() {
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
      const pub = Publisher(channel);
      assert.ok(pub.awaitReply() instanceof Promise);
    });

    it('should await for reply messages from the channel', function(t, done) {
      const pub = Publisher(channel, { replyQueue: 'reply.queue' });
      pub
        .awaitReply()
        .then(function() {
          assert.equal(channel.consume.mock.callCount(), 1);
          const args = channel.consume.mock.calls[0].arguments;
          assert.ok(args.length >= 3);
          assert.equal(args[0], 'reply.queue');
          assert.equal(typeof args[1], 'function');
          assert.deepEqual(args[2], { noAck: true });
        })
        .asCallback(done);
    });
  });

  describe('the consumeReply() method', function() {
    const reply = {
      content: { foo: 'bar' },
      properties: {
        correlationId: CORRELATION_ID
      }
    };

    const channel = {
      consume: (queue, cb) => cb(reply)
    };

    before(function() {
      // Stub `channel#consume` method and make it call the `consumeReply`
      // callback with a mock `reply` object
      mock.method(channel, 'consume', (queue, cb) => cb(reply));
    });

    afterEach(function() {
      channel.consume.mock.resetCalls();
    });

    it('should call the `repyHandler` callback with a message', function() {
      const replyHandler = mock.fn();
      const pub = Publisher(channel, {
        replyQueue: 'reply.queue',
        replyHandler,
        correlationId: CORRELATION_ID
      });

      pub.awaitReply();
      assert.equal(replyHandler.mock.callCount(), 1);
      assert.deepEqual(replyHandler.mock.calls[0].arguments.slice(0, 1), [
        reply.content.toString()
      ]);
    });

    it('should ignore messages if `correlationId` does not match', function() {
      const replyHandler = mock.fn();
      const pub = Publisher(channel, {
        replyQueue: 'reply.queue',
        replyHandler,
        correlationId: 'foo_' + CORRELATION_ID
      });

      pub.awaitReply();
      assert.equal(replyHandler.mock.callCount(), 0);
    });

    it('should handle reply messages with no content', function() {
      const noContentChannel = {
        consume: (queue, cb) => cb({ properties: reply.properties })
      };

      // Stub `channel#consume` method and make it call the `consumeReply`
      // callback with a mock `reply` object with no `content` property.
      mock.method(noContentChannel, 'consume', (queue, cb) =>
        cb({
          properties: reply.properties
        })
      );

      const replyHandler = mock.fn();
      const pub = Publisher(noContentChannel, {
        replyQueue: 'reply.queue',
        replyHandler,
        correlationId: CORRELATION_ID
      });

      pub.awaitReply();
      assert.equal(replyHandler.mock.callCount(), 1);
      assert.deepEqual(replyHandler.mock.calls[0].arguments.slice(0, 1), [
        undefined
      ]);
    });
  });
});
