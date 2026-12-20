export function integrate(speed, steer, input, gas, reverse, brake, paved, dt) {
  const limit = 13.9;
  if (brake || (gas && reverse))
    speed =
      Math.sign(speed) * Math.max(0, Math.abs(speed) - dt * (brake ? 16 : 12));
  else if (reverse) speed = Math.max(-limit, speed - dt * 6.4);
  else if (gas) speed = Math.min(limit, speed + dt * 5.6);
  else speed = Math.sign(speed) * Math.max(0, Math.abs(speed) - dt * 2.5);
  steer += (input - steer) * (1 - Math.exp(-dt * (input ? 7 : 11)));
  const angle = (steer * 0.62) / (1 + 0.008 * speed ** 2);
  return { speed, steer, angle, turn: (Math.tan(angle) * speed * dt) / 2.3 };
}
