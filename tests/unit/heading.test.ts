import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compassHeading } from '../../src/heading.ts';

const near = (a: number, b: number) => assert.ok(Math.abs(((a - b + 540) % 360) - 180) < 1e-6, `${a} vs ${b}`);

test('compass heading: flat, upright and tilted agree; alpha counts counterclockwise', () => {
  near(compassHeading(0, 0, 0), 0);
  near(compassHeading(90, 0, 0), 270); // top edge turned to the west
  near(compassHeading(270, 90, 0), 90); // held upright, facing east
  near(compassHeading(270, 45, 0), 90); // tilted toward the face, facing east
  near(compassHeading(0, 0, 30), 0); // rolling a flat phone sideways doesn't swing it
});
