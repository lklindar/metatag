
import { GoogleGenAI, Type } from "@google/genai";
import { MetadataResult, AssetType } from "../types";

export const generateMetadata = async (
  imageDataBase64: string,
  assetType: AssetType
): Promise<MetadataResult> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  let specificRules = "";
  if (assetType === 'vector') {
    specificRules = "You MUST include the keywords 'vector' and 'illustration' in the keywords list.";
  } else if (assetType === 'video') {
    specificRules = "You MUST include the keywords '4k' and 'video' in the keywords list.";
  }

  const prompt = `Analyze this ${assetType} for professional stock metadata. 
  Follow these rules strictly:
  1. Title: Max 30 words. NO punctuation marks like dash (-), colon (:), or parentheses ( ).
  2. Description: Max 30 words. NO punctuation marks like dash (-), colon (:), or parentheses ( ).
  3. Keywords: Exactly 49 keywords. All lowercase, NO caps lock. Each keyword must be a single word. Separate with commas. All in English. Format like: word1, word2, word3...
  ${specificRules}
  
  Output the result as a JSON object.`;

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: 'image/jpeg',
            data: imageDataBase64.split(',')[1],
          },
        },
        { text: prompt },
      ],
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          keywords: { type: Type.STRING },
        },
        required: ["title", "description", "keywords"],
      },
    },
  });

  const result = JSON.parse(response.text || '{}');
  return result as MetadataResult;
};
