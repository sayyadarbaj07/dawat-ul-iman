const mongoose = require("mongoose");

const rollCounterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
      default: "global"
    },
    lastRollNumber: {
      type: Number,
      required: true,
      default: 0
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("RollCounter", rollCounterSchema);
