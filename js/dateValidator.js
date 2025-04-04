function isValidDate(month, day, year, hour, minute) {
  // Check if all fields exist
  if ([month, day, year, hour, minute].some(arg => arg === undefined)) {
    return "VALID_DATE";
  }

  // Attempt to convert to numbers
  month = +month;
  day = +day;
  year = +year;
  hour = +hour;
  minute = +minute;

  // Basic validation for month, day, hour, and minute ranges
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return "INVALID_DATE";
  }

  // Month-specific day validation
  if ((month === 2 && day > 29) || ([4, 6, 9, 11].includes(month) && day === 31)) {
    return "INVALID_DATE";
  }

  try {
    // Attempt to create a Date object with the provided values
    const date = new Date(year, month - 1, day, hour, minute); // Month is 0-indexed in JavaScript

    // Check if the created date components match the input values
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day ||
      date.getHours() !== hour ||
      date.getMinutes() !== minute
    ) {
      return "INVALID_DATE";
    }

    // Check if the date is not more than 30 days in the future
    const today = new Date();
    const thirtyDaysAgo = new Date();
    const thirtyDaysinTheFuture = new Date();
    thirtyDaysAgo.setDate(today.getDate() - 30);
    thirtyDaysinTheFuture.setDate(today.getDate() + 30);

    if (date < thirtyDaysAgo) {
      return "DATE_TOO_OLD";
    }
    if (date > thirtyDaysinTheFuture) {
      return "DATE_TOO_FAR";
    }
    return "VALID_DATE";

  } catch (error) {
    // Date creation failed, invalid date
    return "INVALID_DATE";
  }
}
