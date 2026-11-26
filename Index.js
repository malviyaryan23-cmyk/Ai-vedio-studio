
const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Client folder ka path
const clientPath = path.join(__dirname, "../client");

app.use(express.json());

// Frontend static files
app.use(express.static(clientPath));

// Home page
app.get("/", (req, res) => {
  res.sendFile(path.join(clientPath, "index.html"));
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
  console.log(`AI Video Studio running on port ${PORT}`);
});
