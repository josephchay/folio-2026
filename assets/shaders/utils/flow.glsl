// SCROLL FLOW: what scrolling does to the shaders.
//
// Inspired by the bezier-curve slider coding session at
// https://www.youtube.com/watch?v=L9atn_cWt_g: the picture is not pushed around as a
// whole, it is bent along a cubic bezier curve. The four control points of the curve are
// how fast the page was scrolling a moment ago, newest first (see lib/scroll-flow.js), so
//
//   - scrolling pulls the top of the screen first and the bottom a beat later: the
//     pattern leans into an S that travels down the screen and then settles,
//   - the stripes turn with the curve instead of just sliding sideways,
//   - fast scrolling stretches everything along the scroll direction.
//
// Nothing happens while the page stands still: all four numbers are 0 and every function
// here gives its input back untouched.
//
// The shaders declare the uniforms and hand them in:
//
//   uniform vec4 flow;       -1 to 1 each, the control points of the curve
//   uniform float flowPhase; where the page is scrolled to, in radians
//
// Positions are in canvas units, like utils/designs. Here y grows DOWNWARDS, so the top
// of the screen is where the curve starts.

// how far the pattern leans sideways at full speed, in canvas units
const float FLOW_SIDE = 0.32;
// how much the stripes turn to follow the curve
const float FLOW_TILT = 1.6;
// how much fast scrolling stretches the pattern along the scroll direction
const float FLOW_STRETCH = 0.2;

// a cubic bezier through four numbers
float bezier3(float t, vec4 p) {
  float s = 1.0 - t;

  return s * s * s * p.x + 3.0 * s * s * t * p.y + 3.0 * s * t * t * p.z + t * t * t * p.w;
}

// how fast that curve changes along t
float bezier3Slope(float t, vec4 p) {
  float s = 1.0 - t;

  return 3.0 * (s * s * (p.y - p.x) + 2.0 * s * t * (p.z - p.y) + t * t * (p.w - p.z));
}

// the strongest of the two newest control points, how hard the scroll is going right now
float flowSpeed(vec4 flow) {
  return max(abs(flow.x), abs(flow.y));
}

// Bends the space a pattern is drawn in, so the pattern follows the curve.
//
// u     position in canvas units, y growing down
// t     0 at the top of the screen, 1 at the bottom
// span  how much of the screen height the canvas covers, 1.0 for the hero
// flow  the control points
vec2 flowWarp(vec2 u, float t, float span, vec4 flow) {
  float side = bezier3(t, flow) * FLOW_SIDE;

  // the screen is two canvas units tall when the canvas fills it
  float lean = bezier3Slope(t, flow) * FLOW_SIDE * span * 0.5;
  float angle = clamp(lean * FLOW_TILT, -0.5, 0.5);

  // the position across the curve, and how far along the curve a point is
  float across = u.x - side;
  vec2 bent = vec2(across, u.y + across * angle);

  bent.y *= 1.0 - FLOW_STRETCH * flowSpeed(flow);

  return bent;
}
