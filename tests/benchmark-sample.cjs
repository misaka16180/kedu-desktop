// Fictional round numbers for tests. They never ship with the app.
const values = {
  "gpt-6.3-astra": [430, 2400, 4800, 11000, 16],
  "gpt-6.2-sol": [225, 2300, 4600, 10900, null],
  "gpt-6.2-astra": [200, 2000, 4000, 9000, null],
  "gpt-6-sol": [250, 2900, 5800, 9600, null],
  "gpt-6.1-terra": [220, 2100, 4200, 10100, null],
  "gpt-6-astra": [240, 2700, 5400, 10800, null],
};
function seedNode() {
  Object.defineProperty(globalThis, "localStorage", {
    value: {
      getItem: (k) =>
        k === "kedu.localBenchmark.v1" ? JSON.stringify(values) : null,
    },
    configurable: true,
  });
}
module.exports = { values, seedNode };
