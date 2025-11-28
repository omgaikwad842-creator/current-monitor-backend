const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const { MongoClient } = require("mongodb");

const app = express();

// 🔥 IMPORTANT: Render will give PORT dynamically
const PORT = process.env.PORT || 3000;

// --------- CORS FIX (allow frontend access) ----------
app.use(
  cors({
    origin: "*", // allow all (Render + ESP + frontend)
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type"],
  })
);

app.use(express.json());

// ------------ MONGODB SETUP ------------
const uri =
  "mongodb+srv://omgaikwad842_db_user:ctc2eHZOzLISZcWL@cluster0.fsfxohh.mongodb.net/?appName=Cluster0";

const client = new MongoClient(uri);

let readingsCollection;
let usersCollection;

// ------------ MAIN START FUNCTION ------------
async function startServer() {
  try {
    await client.connect();
    console.log("✅ Connected to MongoDB Atlas");

    const db = client.db("current_monitor_db");

    readingsCollection = db.collection("readings");
    usersCollection = db.collection("users");

    // 1️⃣ CREATE DEFAULT ADMIN
    const adminEmail = "admin@gmail.com";
    const adminPass = "123456";

    const existing = await usersCollection.findOne({ email: adminEmail });

    if (!existing) {
      const hashed = await bcrypt.hash(adminPass, 10);

      await usersCollection.insertOne({
        email: adminEmail,
        password: hashed,
        role: "admin",
        createdAt: new Date(),
      });

      console.log("👤 Default Admin Created:", adminEmail);
    } else {
      console.log("🔵 Admin already exists.");
    }

    // 2️⃣ LOGIN API
    app.post("/api/login", async (req, res) => {
      try {
        const { email, password } = req.body;

        const user = await usersCollection.findOne({ email });

        if (!user) {
          return res
            .status(400)
            .json({ success: false, message: "User not found" });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
          return res
            .status(400)
            .json({ success: false, message: "Wrong password" });
        }

        res.json({ success: true, message: "Login successful" });
      } catch (err) {
        console.error("❌ Login Error:", err);
        res.status(500).json({ success: false, message: "Server error" });
      }
    });

    // 3️⃣ SAVE CURRENT FROM ESP8266
    app.post("/api/current", async (req, res) => {
      try {
        const { current } = req.body;

        if (typeof current !== "number") {
          return res.status(400).json({ error: "current must be a number" });
        }

        const doc = {
          current,
          createdAt: new Date(),
        };

        await readingsCollection.insertOne(doc);

        console.log("💾 Current saved to DB:", current);

        res.json({ status: "ok", current });
      } catch (err) {
        console.error("❌ Error in /api/current:", err);
        res.status(500).json({ error: "Server error" });
      }
    });

    // 4️⃣ GET LATEST
    app.get("/api/latest", async (req, res) => {
      try {
        const latest = await readingsCollection
          .find()
          .sort({ createdAt: -1 })
          .limit(1)
          .toArray();

        if (latest.length === 0) {
          return res.json({ current: null, createdAt: null });
        }

        res.json(latest[0]);
      } catch (err) {
        console.error("❌ Error in /api/latest:", err);
        res.status(500).json({ error: "Server error" });
      }
    });

    // 5️⃣ FULL HISTORY
    app.get("/api/history", async (req, res) => {
      try {
        const data = await readingsCollection
          .find()
          .sort({ createdAt: -1 })
          .toArray();

        res.json(data);
      } catch (err) {
        console.error("❌ Error in /api/history:", err);
        res.status(500).json({ error: "Server error" });
      }
    });

    // START SERVER
    app.listen(PORT, () => {
      console.log(`🚀 Server running on PORT ${PORT}`);
    });
  } catch (err) {
    console.error("❌ Failed to start server:", err);
    process.exit(1);
  }
}

startServer();
