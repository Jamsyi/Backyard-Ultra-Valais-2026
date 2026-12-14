window.REGISTRATIONS_OPEN = false;
window.INFINITY_REGISTRATIONS_OPEN = false;
window.EXPLORER_REGISTRATIONS_OPEN = false;
window.INFINITY_REGISTRATIONS_FINISHED = true;
window.EXPLORER_REGISTRATIONS_FINISHED = false;

window.REGISTRATION_CLOSED_MESSAGE =
  "Les inscriptions ouvriront prochainement.";

window.getRegistrationClosedMessage = function (format) {
  const formatKey = String(format || "")
    .trim()
    .toUpperCase();
  const registrationsFinished =
    (formatKey === "INFINITY" &&
      window.INFINITY_REGISTRATIONS_FINISHED === true) ||
    (formatKey === "EXPLORER" &&
      window.EXPLORER_REGISTRATIONS_FINISHED === true);

  return registrationsFinished
    ? "Les inscriptions sont finies."
    : window.REGISTRATION_CLOSED_MESSAGE;
};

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
