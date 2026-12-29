// On a cross-town jump the grid is discarded in full. Release the
// independent one-way locks, without walking thousands of occupied
// half-metre cells immediately before dropping the same pages.
export function leaveRegion(cars,grid) {
  for(const a of cars) {
    for(const link of a.locks)link.lock.n--;
    a.locks.clear();
  }
  grid.clear();
}

// Keep the first few frames with the most cache misses short. A quiet
// camera can still fill a new area during its normal one-second window.
export function arrivalBudget(fresh,elapsed) {
  if(!fresh)return 1.5;
  return elapsed<.00001 ? .96 : elapsed<.09 ? 1.85 : 3.5;
}
