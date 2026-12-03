import { defineStorage } from "@aws-amplify/backend";

// Flyer photos. Each user can only write and read under their own identity ID.
// A lifecycle rule in backend.ts deletes photos after seven days.
export const storage = defineStorage({
  name: "hillFlyers",
  access: (allow) => ({
    "flyers/{entity_id}/*": [allow.entity("identity").to(["read", "write", "delete"])],
  }),
});
