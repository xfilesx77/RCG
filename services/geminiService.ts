import { GoogleGenAI, GenerateContentResponse, GroundingChunk, Modality, Part, Type, Video } from "@google/genai";
import { getConfig } from './configService';
import logService from './logService';

// --- Client Management ---

// Stores the API key selected specifically for Veo.
let veoApiKey: string | null = null;
let hasAttemptedKeySelection = false;

// Client for general purpose Gemini models, uses key from Settings
const getAiClient = (): GoogleGenAI => {
    const { apiKey } = getConfig();
    if (!apiKey) {
        const errorMsg = 'API Key is not configured. Please set it in the Settings page.';
        logService.add('ERROR', errorMsg);
        throw new Error(errorMsg);
    }
    logService.add('DEBUG', 'General AI Client initialized.');
    return new GoogleGenAI({ apiKey });
}

/**
 * Initializes and returns a GoogleGenAI client specifically for Veo video models.
 * This is now an async function because it depends on the user selecting a key via a dialog.
 * It enforces the mandatory API key selection flow required by the Veo environment.
 * @returns A promise that resolves with an initialized GoogleGenAI client for Veo.
 * @throws An error if the user has not selected an API key.
 */
const getVideoAiClient = async (): Promise<GoogleGenAI> => {
    const { apiKey } = getConfig();
    if (!apiKey) {
        hasAttemptedKeySelection = false;
        veoApiKey = null;
        const errorMsg = 'API Key is not configured. Please set it in the Settings page.';
        logService.add('ERROR', errorMsg);
        throw new Error(errorMsg);
    }

    veoApiKey = apiKey;
    hasAttemptedKeySelection = true;
    logService.add('DEBUG', 'Video AI Client initialized.');
    return new GoogleGenAI({ apiKey: veoApiKey });
};

// --- Image Generation ---
export const generateImage = async (prompt: string, aspectRatio: string): Promise<string> => {
    try {
        logService.add('INFO', `Starting image generation with aspect ratio ${aspectRatio}.`);
        const ai = getAiClient();
        // Check if a camera/lens is already specified in the prompt to avoid duplication.
        const hasCameraInfo = /shot on|camera|lens|leica|red magic|ranger monstro|iphone/i.test(prompt);
        const finalPrompt = hasCameraInfo ? prompt : `${prompt}, shot on a Red Magic 10 Pro with a Leica 35mm lens`;

        const response = await ai.models.generateImages({
            model: 'imagen-4.0-generate-001',
            prompt: finalPrompt,
            config: {
                numberOfImages: 1,
                outputMimeType: 'image/png',
                aspectRatio: aspectRatio as "1:1" | "16:9" | "9:16" | "4:3" | "3:4",
            },
        });

        if (response.generatedImages && response.generatedImages.length > 0) {
            logService.add('INFO', 'Image generation successful.');
            const base64ImageBytes: string = response.generatedImages[0].image.imageBytes;
            return `data:image/png;base64,${base64ImageBytes}`;
        }
        throw new Error('Image generation failed to return an image.');
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during image generation.';
        logService.add('ERROR', `Image generation failed: ${errorMessage}`);
        throw error;
    }
};

// --- Video Generation (Veo) ---
const pollVideoOperation = async (ai: GoogleGenAI, operation: any): Promise<any> => {
    let pollCount = 0;
    while (!operation.done) {
        pollCount++;
        logService.add('DEBUG', `Polling video operation status (Attempt ${pollCount}).`);
        await new Promise(resolve => setTimeout(resolve, 5000)); // Poll every 5 seconds
        operation = await ai.operations.getVideosOperation({ operation });
    }
    logService.add('INFO', 'Video operation polling complete.');
    return operation;
};

const downloadVideo = async (downloadLink: string): Promise<string> => {
    logService.add('INFO', 'Preparing to download generated video.');
    const { bearerToken } = getConfig();
    
    if (!veoApiKey) {
        const errorMsg = "Veo API Key is missing. Cannot download the video.";
        logService.add('ERROR', errorMsg);
        throw new Error(errorMsg);
    }

    const videoUrl = new URL(downloadLink);
    videoUrl.searchParams.append('key', veoApiKey);

    const headers: HeadersInit = {};
    if (bearerToken) {
        headers['Authorization'] = `Bearer ${bearerToken}`;
    }

    logService.add('DEBUG', `Fetching video from: ${videoUrl.toString()}`);
    const videoResponse = await fetch(videoUrl.toString(), { headers });
    
    if (!videoResponse.ok) {
        const errorText = await videoResponse.text();
        const errorMsg = `Failed to download generated video. Status: ${videoResponse.status}. Response: ${errorText}`;
        logService.add('ERROR', errorMsg);
        if (videoResponse.status === 404 || errorText.includes("Requested entity was not found")) {
             hasAttemptedKeySelection = false;
             veoApiKey = null;
            throw new Error(`Download failed (404 Not Found). The selected API Key may have expired or is invalid. Please select a key again.`);
        }
        throw new Error(`Failed to download generated video. Status: ${videoResponse.status}`);
    }
    
    logService.add('INFO', 'Video download successful. Creating local URL.');
    const videoBlob = await videoResponse.blob();
    return URL.createObjectURL(videoBlob);
};

export const generateVideoFromPrompt = async (prompt: string, aspectRatio: "16:9" | "9:16"): Promise<string> => {
    try {
        logService.add('INFO', `Starting text-to-video generation.`);
        const ai = await getVideoAiClient();
        let operation = await ai.models.generateVideos({
            model: 'veo-3.1-generate-preview',
            prompt,
            config: { numberOfVideos: 1, resolution: '720p', aspectRatio }
        });

        operation = await pollVideoOperation(ai, operation);
        
        const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
        if (!downloadLink) throw new Error("Video generation failed to produce a download link.");
        
        return downloadVideo(downloadLink);
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during text-to-video generation.';
        logService.add('ERROR', `Text-to-video failed: ${errorMessage}`);
        throw error;
    }
};

export const generateVideoFromImage = async (prompt: string | undefined, image: { data: string, mimeType: string }, aspectRatio: "16:9" | "9:16"): Promise<string> => {
    try {
        logService.add('INFO', `Starting image-to-video generation.`);
        const ai = await getVideoAiClient();
        let operation = await ai.models.generateVideos({
            model: 'veo-3.1-generate-preview',
            prompt: prompt || "Animate this image.",
            image: { imageBytes: image.data, mimeType: image.mimeType },
            config: { numberOfVideos: 1, resolution: '720p', aspectRatio }
        });

        operation = await pollVideoOperation(ai, operation);

        const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
        if (!downloadLink) throw new Error("Video generation failed to produce a download link.");

        return downloadVideo(downloadLink);
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during image-to-video generation.';
        logService.add('ERROR', `Image-to-video failed: ${errorMessage}`);
        throw error;
    }
};

export const extendVideo = async (prompt: string, video: Video): Promise<string> => {
    try {
        logService.add('INFO', `Starting video extension with prompt: "${prompt}"`);
        const ai = await getVideoAiClient();
        let operation = await ai.models.generateVideos({
            model: 'veo-3.1-generate-preview',
            video: video,
            prompt: prompt,
            config: { numberOfVideos: 1, resolution: '720p' }
        });

        operation = await pollVideoOperation(ai, operation);

        const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
        if (!downloadLink) throw new Error("Video extension failed to produce a download link.");

        return downloadVideo(downloadLink);
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during video extension.';
        logService.add('ERROR', `Video extension failed: ${errorMessage}`);
        throw error;
    }
};


// --- Image Analysis ---
export const analyzeImageWithPrompt = async (prompt: string, image: { data: string; mimeType: string }): Promise<string> => {
    try {
        logService.add('INFO', 'Starting image analysis.');
        const ai = getAiClient();
        const imagePart = { inlineData: { mimeType: image.mimeType, data: image.data } };
        const textPart = { text: prompt };

        const response: GenerateContentResponse = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts: [imagePart, textPart] },
        });
        
        logService.add('INFO', 'Image analysis successful.');
        return response.text;
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during image analysis.';
        logService.add('ERROR', `Image analysis failed: ${errorMessage}`);
        throw error;
    }
};

// --- Character Analysis from Image ---
const characterSchema = {
    type: Type.OBJECT,
    properties: {
        jenisKelamin: { type: Type.STRING, description: 'Gender of the character (e.g., "Wanita", "Pria").' },
        usia: { type: Type.STRING, description: 'Estimated age of the character (e.g., "25 tahun").' },
        etnis: { type: Type.STRING, description: 'Apparent ethnicity or race of the character.' },
        warnaKulit: { type: Type.STRING, description: 'The skin tone of the character.' },
        bentukWajah: { type: Type.STRING, description: 'The shape of the face (e.g., "Oval", "Bulat").' },
        warnaMata: { type: Type.STRING, description: 'The color of the eyes.' },
        bentukMata: { type: Type.STRING, description: 'The shape of the eyes (e.g., "Almond").' },
        warnaRambut: { type: Type.STRING, description: 'The color of the hair.' },
        panjangRambut: { type: Type.STRING, description: 'The length of the hair.' },
        gayaRambut: { type: Type.STRING, description: 'The style and texture of the hair (e.g., "Lurus dan tebal").' },
        bentukTubuh: { type: Type.STRING, description: 'The body shape or build of the character (e.g., "Langsing").' },
        gayaPakaian: { type: Type.STRING, description: 'The general style of clothing worn by the character.' },
        atasan: { type: Type.STRING, description: 'Description of the top/shirt.' },
        bawahan: { type: Type.STRING, description: 'Description of the bottoms/pants/skirt.' },
        outerwear: { type: Type.STRING, description: 'Description of any outerwear, if visible.' },
        alasKaki: { type: Type.STRING, description: 'Description of the footwear, if visible.' },
        perhiasan: { type: Type.STRING, description: 'Description of any jewelry, if visible.' },
        kacamata: { type: Type.STRING, description: 'Description of any glasses, if visible.' },
        penutupKepala: { type: Type.STRING, description: 'Description of any headwear, if visible.' },
        ekspresi: { type: Type.STRING, description: 'The facial expression of the character.' },
        postur: { type: Type.STRING, description: 'The posture of the character.' },
        lingkungan: { type: Type.STRING, description: 'A brief description of the background or environment.' },
    },
};

export const analyzeCharacterImage = async (image: { data: string; mimeType: string }): Promise<any> => {
    try {
        logService.add('INFO', 'Analyzing character image to extract details.');
        const ai = getAiClient();
        
        const imagePart = { inlineData: { mimeType: image.mimeType, data: image.data } };
        const textPart = { text: "Analyze the character in this image and describe them based on the provided schema. Fill in the fields with descriptive details observed from the image. Make reasonable estimates for fields that are not immediately obvious but can be inferred." };

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts: [imagePart, textPart] },
            config: {
                responseMimeType: "application/json",
                responseSchema: characterSchema,
            },
        });

        logService.add('DEBUG', 'Parsing character details from JSON response.');
        const resultText = response.text.trim();
        const characterData = JSON.parse(resultText);
        logService.add('INFO', 'Character image analysis successful.');
        return characterData;
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during character analysis.';
        logService.add('ERROR', `Character analysis failed: ${errorMessage}`);
        throw new Error("The AI returned an invalid format. Please try another image.");
    }
};

// --- Image Generation from multiple images ---
export const generateImageFromImages = async (prompt: string, images: { data: string; mimeType: string }[]): Promise<string> => {
    try {
        logService.add('INFO', `Starting image-from-image generation with ${images.length} reference images.`);
        const ai = getAiClient();
        
        const imageParts: Part[] = images.map(image => ({
            inlineData: { mimeType: image.mimeType, data: image.data },
        }));
        
        const hasCameraInfo = /shot on|camera|lens|leica|red magic|ranger monstro|iphone/i.test(prompt);
        const modifiedPrompt = hasCameraInfo ? prompt : `${prompt}, shot on a Red Magic 10 Pro with a Leica 35mm lens`;
        const textPart: Part = { text: modifiedPrompt };

        const response: GenerateContentResponse = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image',
            contents: { parts: [...imageParts, textPart] },
            config: { responseModalities: [Modality.IMAGE] },
        });
        
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                logService.add('INFO', 'Image-from-image generation successful.');
                return `data:image/png;base64,${part.inlineData.data}`;
            }
        }

        throw new Error('Image generation from reference images failed to return an image part.');
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during image-from-image generation.';
        logService.add('ERROR', `Image-from-image generation failed: ${errorMessage}`);
        throw error;
    }
};

export const analyzeGeneratedImageForPrompt = async (image: { data: string; mimeType: string }): Promise<string> => {
    try {
        logService.add('INFO', 'Analyzing generated image to create a new prompt.');
        const ai = getAiClient();
        const imagePart = { inlineData: { mimeType: image.mimeType, data: image.data } };
        const textPart = { text: "Describe this image in a detailed, single-paragraph prompt that could be used to generate a similar image with a generative AI model. Focus on the subject, composition, style, lighting, and any specific details." };

         const response: GenerateContentResponse = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts: [imagePart, textPart] },
        });
        
        logService.add('INFO', 'Image-to-prompt analysis successful.');
        return response.text;
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during image-to-prompt analysis.';
        logService.add('ERROR', `Image-to-prompt analysis failed: ${errorMessage}`);
        throw error;
    }
};

// --- Chat with Search Grounding ---
export const chatWithBot = async (prompt: string): Promise<{ text: string, sources?: GroundingChunk[] }> => {
    try {
        logService.add('INFO', `Sending chat message with search grounding.`);
        const ai = getAiClient();
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                tools: [{ googleSearch: {} }],
            },
        });
        
        logService.add('INFO', 'Chat response received.');
        return { text: response.text, sources: response.candidates?.[0]?.groundingMetadata?.groundingChunks };
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during chat.';
        logService.add('ERROR', `Chat failed: ${errorMessage}`);
        throw error;
    }
};

// --- Story Generation ---
const storySchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        scene_number: { type: Type.INTEGER, description: 'The sequential number of the scene, starting from 1.' },
        prompt: { type: Type.STRING, description: 'A detailed, cinematic, and descriptive prompt for this scene. Focus on visual elements: characters, actions, setting, lighting, and camera angle. This prompt will be used to generate an image or video.' },
      },
      required: ['scene_number', 'prompt']
    },
    description: "An array of scenes for a storyboard, with a maximum of 20 scenes."
};

export const generateStoryScenes = async (theme: string): Promise<{ scene_number: number; prompt: string; }[]> => {
    try {
        logService.add('INFO', `Generating story scenes for theme: "${theme}"`);
        const ai = getAiClient();
        const response = await ai.models.generateContent({
            model: "gemini-2.5-pro",
            contents: theme,
            config: {
                systemInstruction: "You are a creative screenwriter and storyboard artist. Your task is to break down a user's story theme into a sequence of scenes. Each scene must be described as a detailed, vivid, and cinematic prompt that can be used by an AI image or video generator. The total number of scenes should not exceed 20.",
                responseMimeType: "application/json",
                responseSchema: storySchema,
            },
        });
        
        logService.add('DEBUG', 'Parsing story scenes from JSON response.');
        const resultText = response.text.trim();
        const scenes = JSON.parse(resultText);

        if (Array.isArray(scenes)) {
            logService.add('INFO', `Successfully generated ${scenes.length} story scenes.`);
            return scenes;
        }
        throw new Error("Parsed response is not an array.");
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during story generation.';
        logService.add('ERROR', `Story generation failed: ${errorMessage}`);
        throw new Error("The AI returned an invalid format. Please try again with a different theme.");
    }
};

const storyIdeasSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.STRING,
      description: "A single, concise, one-paragraph story idea."
    },
    description: "An array of 3 to 5 creative story ideas."
};

export const generateStoryIdeas = async (currentTheme: string, genre: string | null): Promise<string[]> => {
    try {
        logService.add('INFO', `Generating story ideas for genre: "${genre || 'none'}" and theme: "${currentTheme.substring(0, 30)}..."`);
        const ai = getAiClient();

        let prompt = `You are a world-class screenwriter and creative consultant. Your task is to generate 3 to 5 unique and compelling story ideas.`;

        if (genre && currentTheme) {
            prompt += ` The user is interested in the '${genre}' genre and has a starting theme: "${currentTheme}". Generate ideas that expand upon or are inspired by this combination.`;
        } else if (genre) {
            prompt += ` The user is interested in the '${genre}' genre. Generate fresh and exciting ideas within this genre.`;
        } else if (currentTheme) {
            prompt += ` The user has a starting theme: "${currentTheme}". Generate ideas that are creative variations or different takes on this theme.`;
        } else {
            prompt += ` The user has not provided a genre or theme. Generate a diverse list of popular and intriguing story ideas from various genres.`;
        }

        prompt += ` Each idea should be a concise, one-paragraph summary. Focus on a clear concept, a compelling character, and a central conflict.`;

        const response = await ai.models.generateContent({
            model: "gemini-2.5-pro",
            contents: prompt,
            config: {
                systemInstruction: "You generate creative story ideas and return them as a JSON array of strings.",
                responseMimeType: "application/json",
                responseSchema: storyIdeasSchema,
            },
        });

        logService.add('DEBUG', 'Parsing story ideas from JSON response.');
        const resultText = response.text.trim();
        const ideas = JSON.parse(resultText);

        if (Array.isArray(ideas) && ideas.every(item => typeof item === 'string')) {
            logService.add('INFO', `Successfully generated ${ideas.length} story ideas.`);
            return ideas;
        }
        throw new Error("Parsed response is not an array of strings.");
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error during story idea generation.';
        logService.add('ERROR', `Story idea generation failed: ${errorMessage}`);
        throw new Error("The AI returned an invalid format for story ideas. Please try again.");
    }
};
