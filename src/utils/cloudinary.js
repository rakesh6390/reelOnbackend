const cloudinary = require("cloudinary").v2;

function requireEnv(name) {
  const v = process.env[name];
  if (!v) {
    const err = new Error(`${name} is required`);
    err.statusCode = 500;
    throw err;
  }
  return v;
}

let configured = false;
function configureCloudinary() {
  if (configured) return;
  cloudinary.config({
    cloud_name: requireEnv("CLOUDINARY_CLOUD_NAME"),
    api_key: requireEnv("CLOUDINARY_API_KEY"),
    api_secret: requireEnv("CLOUDINARY_API_SECRET")
  });
  configured = true;
}

async function uploadAvatarBuffer(buffer, { mimetype, userId }) {
  configureCloudinary();
  const base64 = buffer.toString("base64");
  const dataUri = `data:${mimetype};base64,${base64}`;
  return cloudinary.uploader.upload(dataUri, {
    folder: "reelongo/avatars",
    public_id: `user_${userId}_${Date.now()}`,
    overwrite: true,
    resource_type: "image"
  });
}

async function destroyByPublicId(publicId) {
  if (!publicId) return;
  configureCloudinary();
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
  } catch {
    // ignore
  }
}

module.exports = { uploadAvatarBuffer, destroyByPublicId };

