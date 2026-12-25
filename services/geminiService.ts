import { GoogleGenAI } from "@google/genai";

export const generateProductDescription = async (productName: string, category: string): Promise<string> => {
  try {
    // Initialize the AI client here, inside the function, to prevent app crash on load.
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    const prompt = `Write a short, punchy, premium marketing description (max 2 sentences) for a gym product named "${productName}" in the category "${category}". The brand "GYMPYRAMIDS" is mysterious, premium, and elite. Use strong, energetic language.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });

    return response.text || "Description unavailable.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    if (error instanceof TypeError) {
      return "Error: API key not configured. This feature is unavailable on the deployed site without setting up environment variables.";
    }
    return "Could not generate description at this time.";
  }
};