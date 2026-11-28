window.REGISTRATIONS_OPEN = false;
window.INFINITY_REGISTRATIONS_OPEN = false;
window.EXPLORER_REGISTRATIONS_OPEN = false;

window.REGISTRATION_CLOSED_MESSAGE =
  "Les inscriptions ouvriront prochainement.";

window.isRegistrationFormatOpen = function (format) {
  if (window.REGISTRATIONS_OPEN !== true) return false;

  const formatKey = String(format || "")
    .trim()
    .toUpperCase();
  if (formatKey === "INFINITY") {
    return window.INFINITY_REGISTRATIONS_OPEN === true;
  }
  if (formatKey === "EXPLORER") {
    return window.EXPLORER_REGISTRATIONS_OPEN === true;
  }
  return false;
};
