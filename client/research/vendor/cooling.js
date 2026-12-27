export function linearCooling(rate = 1) {
    return (temperature) => temperature - rate;
}
export function geometricCooling(alpha = 0.99) {
    return (temperature) => temperature * alpha;
}
export function logarithmicCooling(c = 1) {
    return (temperature, step) => c / Math.log(1 + step);
}
//# sourceMappingURL=cooling.js.map