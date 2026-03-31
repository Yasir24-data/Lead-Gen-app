import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export interface LeadResult {
  name: string;
  email?: string;
  phone?: string;
  niche: string;
  location: string;
  source: string;
  website?: string;
  reason?: string;
}

export async function searchLeads(niche: string, location: string): Promise<LeadResult[]> {
  const model = "gemini-3-flash-preview";
  
  const prompt = `Find 50 potential clients for a marketing agency that provides design, Meta ads, and photography services. 
  Target niche: ${niche}
  Location: ${location}
  
  Search for businesses or individuals in this area who would benefit from these services. 
  Focus on:
  - New businesses or those with outdated websites/social media.
  - High-visual industries (Real Estate, Restaurants, Events, Fashion, Luxury Goods).
  - Businesses currently running poor ads or no ads.

  CRITICAL: 
  - Provide exactly 50 leads if possible.
  - Ensure NO REPETITIVE entries.
  - For each lead, include:
    - Business/Person Name
    - Publicly available Email (if found)
    - Publicly available Phone number (if found)
    - Website URL
    - A brief reason why they are a good lead.
  
  Return the data strictly as a JSON array of objects.`;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              email: { type: Type.STRING },
              phone: { type: Type.STRING },
              niche: { type: Type.STRING },
              location: { type: Type.STRING },
              source: { type: Type.STRING },
              website: { type: Type.STRING },
              reason: { type: Type.STRING }
            },
            required: ["name", "niche", "location"]
          }
        }
      },
    });

    const text = response.text;
    if (!text) return [];
    
    return JSON.parse(text);
  } catch (error) {
    console.error("Error searching leads:", error);
    return [];
  }
}
