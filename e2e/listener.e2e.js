'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const amqp = require('amqplib');
// Matches docker-compose.yml (npm run services:up).
const AMQP_URL = process.env.AMQP_URL || 'amqp://guest:guest@127.0.0.1:15673';

const seneca = require('seneca')().quiet();

const QUEUE_NAME = 'seneca.add.cmd:test.role:listener';
const EXCHANGE_NAME = 'seneca.topic';
const RK = 'cmd.test.role.listener';

function deleteQueue(ch, queue) {
  return ch
    .deleteQueue(queue)
    .then(() => ch)
    .catch(() => ch.connection.createChannel());
}

function deleteExchange(ch, queue) {
  return ch
    .deleteExchange(queue)
    .then(() => ch)
    .catch(() => ch.connection.createChannel());
}

describe("A Seneca listener with type:'amqp'", function() {
  var ch = null;
  var listener = seneca.use('..', {
    exchange: {
      name: EXCHANGE_NAME,
      options: {
        durable: false,
        autoDelete: true
      }
    },
    listener: {
      queues: {
        options: {
          durable: false,
          exclusive: true
        }
      }
    }
  });

  before(function() {
    // Connect to the broker, delete queue and exchange, and then declare
    // the actual listener. This is to properly test creation of needed AMQP
    // elements during listener initialization.
    return amqp
      .connect(AMQP_URL)
      .then(conn => conn.createChannel())
      .then(channel => deleteQueue(channel, QUEUE_NAME))
      .then(channel => deleteExchange(channel, EXCHANGE_NAME))
      .then(function(channel) {
        seneca.listen({
          type: 'amqp',
          url: AMQP_URL,
          pin: 'cmd:test,role:listener'
        });
        ch = channel;
      });
  });

  before(function(t, done) {
    seneca.ready(() => done());
  });

  after(function() {
    // Close both the channel and the connection to the AMQP broker
    // Declared queue and exchange should be automatically deleted on
    // disconnection
    return ch.close().then(() => ch.connection.close());
  });

  after(function() {
    seneca.close();
  });

  it('should declare a new properly named queue in the broker', function(t, done) {
    ch
      .checkQueue(QUEUE_NAME)
      .then(function(ok) {
        assert.equal(ok.queue, QUEUE_NAME);
      })
      .then(() => done(), done);
  });

  it('should declare an exchange in the broker', function(t, done) {
    ch.checkExchange(EXCHANGE_NAME).then(() => done(), done);
  });

  it('should call the `add()` callback when a new message is published', function(t, done) {
    var message = {
      kind: 'act',
      time: { client_sent: Date.now() },
      act: { cmd: 'test' },
      sync: true
    };

    listener.add('cmd:test', function(payload, cb) {
      var received = seneca.util.clean(payload);
      assert.deepEqual(received, message.act);
      cb(null, { ok: true });
      return done();
    });

    ch.publish(EXCHANGE_NAME, RK, Buffer.from(JSON.stringify(message)), {
      replyTo: 'reply.queue'
    });
  });
});
