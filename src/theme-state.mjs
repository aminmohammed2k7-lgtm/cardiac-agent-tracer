/**
 * Button label and ARIA for the replay theme control.
 * @param {string} storedTheme
 * @param {boolean} prefersDark
 */
export function themeControlState(storedTheme, prefersDark) {
  const stored = storedTheme === "dark" || storedTheme === "light" ? storedTheme : "";
  const dark = stored === "dark" || (stored === "" && prefersDark === true);
  return {
    dataTheme: dark ? "dark" : "light",
    ariaPressed: dark ? "true" : "false",
    label: dark ? "Light theme" : "Dark theme",
  };
}
