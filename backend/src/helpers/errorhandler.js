const errorHandler = (err, req, res, next) => {
  //check if the response header already sent
  if (res.headersSent) {
    // If true, pass the error to the next error handling middleware
    return next(err);
  }

  //set the status code
  const statusCode = res.statusCode
    ? res.statusCode >= 400
      ? res.statusCode
      : 500
    : 500;
  res.status(statusCode);
  //log error stack trace to the console if not in production --> for debugging purposes
  if (process.env.NODE_ENV !== "production") {
    console.log(err);
  }

  res.json({
    message: err.message || "Internal Server Error",
    stack: process.env.NODE_ENV === "production" ? null : err.stack,
  });
};

export default errorHandler;
