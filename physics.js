export function integrate(speed, steer, input, gas, reverse, brake, paved, dt) {
  const slow =
    brake || (gas && reverse) || (gas && speed < 0) || (reverse && speed > 0);
  if (slow || (!gas && !reverse))
    speed =
      Math.sign(speed) *
      Math.max(0, Math.abs(speed) - dt * (brake ? 12 : slow ? 9 : 2.5));
  else speed = Math.max(-4.3, Math.min(13.9, speed + dt * (gas ? 5.3 : -3.4)));
  if (!paved)
    speed =
      Math.sign(speed) *
      Math.max(
        0,
        Math.abs(speed) - Math.min(14 * dt, Math.max(0, Math.abs(speed) - 3)),
      );
  steer += (input - steer) * (1 - Math.exp(-dt * (input ? 7 : 11)));
  const angle = (steer * 0.62) / (1 + 0.008 * speed ** 2);
  return { speed, steer, angle, turn: (Math.tan(angle) * speed * dt) / 2.3 };
}
