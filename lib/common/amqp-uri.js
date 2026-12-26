'use strict';
/**
 * Builds the amqp(s):// connection URI from the connection settings.
 * See https://www.rabbitmq.com/uri-spec.html
 *
 * @module lib/common/amqp-uri
 */
const url = require('node:url');

// Module API
module.exports = {
  format
};

// Settings that become query parameters of the URI.
const QUERY_PARAMETERS = ['frameMax', 'channelMax', 'heartbeat', 'locale'];

/**
 * A part that the given address already has wins over the setting for it.
 *
 * @param  {Object} opts Connection settings: `hostname`, `host`, `url` or
 *                       `href` give the address, and `username`, `password`,
 *                       `port`, `vhost` and the query parameters complete it.
 * @return {String}      The URI, or an empty string without an address.
 */
function format(opts = {}) {
  const address = opts.hostname || opts.host || opts.url || opts.href || '';
  if (!address) {
    return address;
  }

  const uri = Object.assign(
    {},
    url.parse(address.includes('://') ? address : `amqp://${address}`)
  );

  // `host` holds the name and the port, and url.format uses it before them.
  if (opts.host === undefined) {
    uri.host = undefined;
  }
  if (!uri.auth && opts.username && opts.password) {
    uri.auth = `${opts.username}:${opts.password}`;
  }
  if (!uri.port && opts.port) {
    uri.port = opts.port;
  }
  if (!uri.pathname && opts.vhost) {
    uri.pathname = opts.vhost;
  }

  const query = Object.assign({}, uri.query);
  for (const name of QUERY_PARAMETERS) {
    if (name in opts) {
      query[name] = opts[name];
    }
  }
  if (Object.keys(query).length) {
    uri.query = query;
  }

  return url.format(uri);
}
