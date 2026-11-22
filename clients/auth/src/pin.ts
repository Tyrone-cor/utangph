export const validPin = (pin: string): boolean => /^[0-9]{6}$/.test(pin);
export const pinDigits = (value: string): string =>
    value.replace(/[^0-9]/g, "").slice(0, 6);
export function pinError(pin: string, confirmation?: string): string | null {
    if (!validPin(pin)) return "Enter exactly 6 digits.";
    if (confirmation !== undefined && pin !== confirmation)
        return "Your PINs do not match. Please try again.";
    return null;
}
