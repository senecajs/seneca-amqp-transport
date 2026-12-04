'use strict';

const { describe, it, before, after, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');

// use the default options
const DEFAULT_OPTIONS = require('../../../defaults').amqp;
const seneca = require('seneca')()
  .quiet()
  .use('@seneca/transport');
const Client = require('../../../lib/client/client-factory');

describe('On client-factory module', function() {
  const channel = {
    on: Function.prototype,
    publish: () => Promise.resolve(),
    consume: () => Promise.resolve()
  };

  const options = {
    exchange: 'seneca.topic',
    queue: 'seneca.role:create',
    ch: channel,
    options: DEFAULT_OPTIONS
  };

  const transportUtils = {
    make_client: Function.prototype,
    handle_response: Function.prototype,
    prepare_request: () => '',
    stringifyJSON: (seneca, type, msg) => JSON.stringify(msg),
    parseJSON: (seneca, type, msg) => JSON.parse(msg)
  };

  before(function(t, done) {
    mock.method(seneca, 'export', name =>
      name === 'transport/utils' ? transportUtils : undefined
    );
    seneca.ready(() => done());
  });

  after(function() {
    seneca.close();
  });

  describe('the factory function', function() {
    it('should be a function', function() {
      assert.equal(typeof Client, 'function');
    });

    it('should create a Client object with a `start` method', function() {
      const client = Client(seneca, options);
      assert.equal(Object.prototype.toString.call(client), '[object Object]');
      assert.equal(typeof client.start, 'function');
    });
  });

  describe('the Client#start() function', function() {
    it('should make a new Seneca client', function(t, done) {
      // Create seneca.export('transport/utils') stub
      // and spy on utils#make_client function
      const makeClient = mock.method(transportUtils, 'make_client');

      const callback = Function.prototype;
      const client = Client(seneca, options);
      client
        .start(callback)
        .then(() => {
          assert.equal(makeClient.mock.callCount(), 1);
          const args = makeClient.mock.calls[0].arguments;
          assert.ok(args.length >= 4);
          assert.equal(args[0], seneca);
          assert.equal(typeof args[1], 'function');
          assert.deepEqual(args[2], options.options);
          assert.equal(args[3], callback);
        })
        .asCallback(done);
    });
  });

  describe('the Client object', function() {
    before(function() {
      DEFAULT_OPTIONS.meta$ = {
        pattern: 'role:create'
      };
    });

    beforeEach(function() {
      transportUtils['make_client'].mock.restore();
    });

    after(function() {
      delete DEFAULT_OPTIONS.meta$;
    });

    it('should publish a new message to a queue on a Seneca act', function(t, done) {
      // Create seneca.export('transport/utils') stub
      // to make it call the provided callback, which -in turn- ends up
      // calling the `act` function on the client factory
      mock.method(transportUtils, 'make_client', (seneca, cb) =>
        cb(null, null, function(err, done) {
          if (err) {
            throw err;
          }
          return done(options.options, Function.prototype);
        })
      );

      // Spy on `channel#publish()` method
      const publish = mock.method(options.ch, 'publish');

      const client = Client(seneca, options);
      client
        .start(Function.prototype)
        .then(() => assert.equal(publish.mock.callCount(), 1))
        .asCallback(done);
    });

    it('should handle a reply message upon arrival to the queue', function(t, done) {
      const reply = {
        content: JSON.stringify({ foo: 'bar' }),
        properties: {
          correlationId: 'bf6c362d-ca8b-4fa6-b052-2bb462e1b7b5',
          replyTo: 'reply.queue'
        }
      };

      // Create seneca.export('transport/utils') stub
      // to make it call the provided callback
      mock.method(transportUtils, 'make_client', (seneca, cb) =>
        cb(null, null, Function.prototype)
      );

      // Make `channel#consume` call its handler function
      mock.method(channel, 'consume', (queue, handler) =>
        Promise.resolve().then(() => handler(reply))
      );

      // Spy on `utils#handle_response`, which is what is used by
      // Seneca to handle client responses. It should be called on each reply
      let handleResponse = mock.method(transportUtils, 'handle_response');

      // Add `correlationId` to the passed options
      let opts = Object.assign({}, options);
      opts.options.correlationId = reply.properties.correlationId;

      const client = Client(seneca, opts);
      client
        .start(Function.prototype)
        .then(() => assert.equal(handleResponse.mock.callCount(), 1))
        .asCallback(done);
    });
  });
});
