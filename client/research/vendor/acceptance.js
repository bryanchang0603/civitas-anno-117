export const metropolisAcceptance = (energyDelta, temperature) => {
    if (energyDelta < 0)
        return true;
    if (temperature <= 0)
        return false;
    return Math.random() < Math.exp(-energyDelta / temperature);
};
//# sourceMappingURL=acceptance.js.map