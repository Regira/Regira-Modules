# Exporting the core controllers

As of 2026-12-08. Sources: `Regira-Modules`, branch `wip` at `c9b0ced` (6.7.0, unreleased): `src/core/index.ts`,
`src/core/entities`, `src/react`, `src/vue/entities`, `__tests__/packaging/exports.test.js`.

**Status: open, no work planned. One decision is open.**

## The question

The controllers in `src/core/entities` (`createDetails`, `createForm`, `createSearchView`, …) are not exported from
`./core`. `./react` hands each one out as `controller`, typed with the core's declarations, and `vue/*` wraps them.

Exporting them makes them public API, with an export snapshot and a guide of their own. Decide that when an app
without either layer asks for them, or when an Angular layer is built.
