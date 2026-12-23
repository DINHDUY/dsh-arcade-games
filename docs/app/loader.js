// __ModuleLoader__ — classic (non-module) script.
//
// Every plugin browser bundle registers itself with:
//   window.__ModuleLoader__.load({ id, factory(require) })
// before the host drains the queue. The host calls finish() once all
// <script> tags from plugins/list.json have settled; whenReady() then
// resolves with the collected bundles. Works whether finish() runs before
// or after whenReady() (no boot race).
(function () {
  'use strict';

  var bundles = [];
  var finished = false;
  var readyResolvers = [];

  var loader = {
    /** Register a bundle. Called by every plugin client.js. */
    load: function (entry) {
      if (!entry || typeof entry.factory !== 'function') {
        console.warn('[loader] ignoring malformed bundle registration', entry);
        return;
      }
      bundles.push({ id: entry.id || '(anonymous)', factory: entry.factory });
    },

    /** Resolve once the queue is closed, with the collected bundles. */
    whenReady: function () {
      return new Promise(function (resolve) {
        if (finished) {
          resolve(loader.drain());
        } else {
          readyResolvers.push(resolve);
        }
      });
    },

    /** Take all registered bundles out of the queue. */
    drain: function () {
      var list = bundles;
      bundles = [];
      return list;
    },

    /** Close the queue: bundles registered after this point are ignored. */
    finish: function () {
      if (finished) return;
      finished = true;
      var drained = loader.drain();
      while (readyResolvers.length) {
        readyResolvers.shift()(drained);
      }
    },
  };

  window.__ModuleLoader__ = loader;
})();