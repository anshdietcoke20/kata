// Shared JSON shape for API responses: "_id" -> "id", drop "__v"
export const cleanJSON = {
  transform: (_doc: unknown, ret: Record<string, unknown>) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
};
