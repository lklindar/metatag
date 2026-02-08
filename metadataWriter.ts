
import piexif from "piexifjs";

export const embedMetadataInJpeg = async (base64Data: string, title: string, description: string, keywords: string): Promise<string> => {
  try {
    const zeroth: any = {};
    const exif: any = {};
    const gps: any = {};

    // Standard IPTC-like fields in EXIF
    zeroth[piexif.ImageIFD.ImageDescription] = description;
    zeroth[piexif.ImageIFD.XPTitle] = title.split('').map(c => c.charCodeAt(0)); // Windows uses UTF-16
    zeroth[piexif.ImageIFD.XPKeywords] = keywords.split('').map(c => c.charCodeAt(0));
    zeroth[piexif.ImageIFD.XPComment] = description.split('').map(c => c.charCodeAt(0));
    
    // Software tag
    zeroth[piexif.ImageIFD.Software] = "StockMaster AI";

    const exifObj = { "0th": zeroth, "Exif": exif, "GPS": gps };
    const exifBytes = piexif.dump(exifObj);
    
    // Remove existing exif and insert new
    const cleanBase64 = piexif.remove(base64Data);
    const newBase64 = piexif.insert(exifBytes, cleanBase64);
    
    return newBase64;
  } catch (e) {
    console.error("Error embedding metadata:", e);
    return base64Data;
  }
};

// For videos and vectors, we rely on the ZIP download with sidecar or original files 
// as rewriting binary headers for MP4/EPS is extremely complex in pure browser JS.
