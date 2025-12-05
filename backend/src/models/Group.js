import mongoose from "mongoose";

const { Schema } = mongoose;

const GroupSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    members: [{ type: Schema.Types.ObjectId, ref: "User" }],
    type: { type: String, default: "group" },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

GroupSchema.index({ owner: 1 });
GroupSchema.index({ members: 1 });

export default mongoose.model("Group", GroupSchema);
