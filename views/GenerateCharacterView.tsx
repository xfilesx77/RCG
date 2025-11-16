import React, { useState, useCallback, ChangeEvent, useRef, useEffect } from 'react';
import { generateImage, analyzeCharacterImage, generateVideoFromImage, generateImageFromImages } from '../services/geminiService';
import { fileToBase64, downloadFile } from '../utils/fileUtils';
import { UserCircleIcon, ChevronDownIcon, ImageIcon, SparklesIcon, RefreshIcon, DownloadIcon, VideoIcon, CameraIcon, EyeIcon } from '../components/icons/Icons';
import { saveState, loadState } from '../services/configService';
import logService from '../services/logService';

type AspectRatio = "1:1" | "16:9" | "9:16" | "4:3" | "3:4";

interface UploadedImageFile {
    file: File;
    preview: string;
}

// Helper function to add a delay between async operations
const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

const Accordion: React.FC<{ title: string; children: React.ReactNode; defaultOpen?: boolean }> = ({ title, children, defaultOpen = false }) => {
    const [isOpen, setIsOpen] = useState(defaultOpen);
    return (
        <div className="border border-gray-700/80 rounded-lg">
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="w-full flex justify-between items-center p-4 bg-gray-800/60 hover:bg-gray-800/90 rounded-t-lg"
            >
                <h3 className="font-semibold text-white">{title}</h3>
                <ChevronDownIcon className={`w-5 h-5 transition-transform ${isOpen ? 'transform rotate-180' : ''}`} />
            </button>
            {isOpen && <div className="p-4 bg-gray-800/40 rounded-b-lg">{children}</div>}
        </div>
    );
};

const TextInput: React.FC<{ label: string; value: string; onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void; placeholder?: string; name: string; className?: string }> = ({ label, name, className, ...props }) => (
    <div className={className}>
        <label htmlFor={name} className="block text-sm font-medium text-gray-400 mb-1">{label}</label>
        <input type="text" id={name} name={name} {...props} className="w-full bg-gray-900/50 rounded-md px-3 py-2 text-gray-200 border border-gray-600 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-sm" />
    </div>
);

const SelectInput: React.FC<{ label: string; value: string; onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void; name: string; children: React.ReactNode }> = ({ label, name, ...props }) => (
    <div>
        <label htmlFor={name} className="block text-sm font-medium text-gray-400 mb-1">{label}</label>
        <select id={name} name={name} {...props} className="w-full bg-gray-900/50 rounded-md px-3 py-2 text-gray-200 border border-gray-600 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-sm">
           {props.children}
        </select>
    </div>
);

const initialFormData = {
    namaKarakter: '', jenisKelamin: 'Wanita', usia: '25 tahun', etnis: 'Asia', warnaKulit: 'Sawo matang',
    bentukWajah: 'Oval', warnaMata: 'Coklat tua', bentukMata: 'Almond', detailMata: 'Alis tebal alami',
    bentukHidung: 'Mancung sedang', bentukBibir: 'Penuh', warnaBibir: 'Merah muda alami', bentukRahang: 'Halus',
    tahiLalat: '', bekasLuka: '', bintikBintik: '',
    warnaRambut: 'Hitam legam', panjangRambut: 'Panjang sebahu', gayaRambut: 'Lurus dan tebal', detailGaya: '',
    tinggiBadan: '165 cm', bentukTubuh: 'Langsing', tato: '', tandaLahir: '',
    gayaPakaian: 'Kasual modern', atasan: 'T-shirt putih', bawahan: 'Jeans biru', outerwear: '', alasKaki: 'Sneakers putih', warnaPola: 'Warna solid, netral',
    anting: '', aksesorisLeher: '', aksesorisTangan: '', kacamata: '', penutupKepala: '',
    ekspresi: 'Senyum tipis misterius', postur: 'Tegak dan percaya diri', bendaPendamping: '', lingkungan: 'Di sebuah kafe perkotaan',
    gayaSeni: 'Fotorealistik', kualitas: '8K, sangat detail', pencahayaan: 'Cahaya sore keemasan', paletWarna: 'Hangat dan alami', tipeShot: 'Medium shot',
    promptNegatif: 'bad anatomy, distorted face, extra limbs, blurry, inconsistent character, different hair, wrong clothes, watermark, signature, text, logo',
};


const buildCharacterPrompt = (data: typeof initialFormData): string => {
    const parts: string[] = [];
    
    let identity = `${data.gayaSeni}, ${data.kualitas} ${data.tipeShot}, shot on a Red Magic 10 Pro with a Leica 35mm lens, of a`;
    if (data.usia) identity += ` ${data.usia}`;
    if (data.etnis) identity += ` ${data.etnis}`;
    if (data.jenisKelamin) identity += ` ${data.jenisKelamin}`;
    if (data.namaKarakter) identity += ` named ${data.namaKarakter}`;
    parts.push(identity + ".");

    const faceDetails = [
        data.bentukWajah && `${data.bentukWajah} face`,
        data.warnaKulit && `${data.warnaKulit} skin with natural, realistic texture including subtle pores and imperfections`,
        data.bentukMata && `${data.bentukMata} shaped ${data.warnaMata} eyes`,
        data.detailMata,
        data.bentukHidung && `${data.bentukHidung} nose`,
        data.bentukBibir && `${data.bentukBibir} ${data.warnaBibir} lips`,
        data.bentukRahang && `${data.bentukRahang} jawline`
    ].filter(Boolean).join(", ");
    if (faceDetails) parts.push(`She has a ${faceDetails}.`);
    
    const uniqueFeatures = [data.tahiLalat, data.bekasLuka, data.bintikBintik].filter(Boolean).join(", ");
    if (uniqueFeatures) parts.push(`Unique features include: ${uniqueFeatures}.`);

    const hair = [data.panjangRambut, data.gayaRambut, data.warnaRambut].filter(Boolean).join(" ");
    if (hair) parts.push(`Her hair is ${hair}. ${data.detailGaya || ''}`);

    const body = [data.tinggiBadan && `around ${data.tinggiBadan} tall`, data.bentukTubuh && `with a ${data.bentukTubuh} build`].filter(Boolean).join(" ");
    if (body) parts.push(`She is ${body}.`);
    const bodyFeatures = [data.tato, data.tandaLahir].filter(Boolean).join(", ");
    if (bodyFeatures) parts.push(`Body features: ${bodyFeatures}.`);

    parts.push(`Her clothing style is ${data.gayaPakaian}.`);
    const outfit = [
        data.atasan && `wearing a ${data.atasan}`,
        data.bawahan && `a pair of ${data.bawahan}`,
        data.outerwear && `and ${data.outerwear}`,
        data.alasKaki && `with ${data.alasKaki}`
    ].filter(Boolean).join(", ");
    if(outfit) parts.push(`She is ${outfit}.`);
    if(data.warnaPola) parts.push(`Her outfit has a dominant color palette of ${data.warnaPola}.`);
    
    const positiveAccessories = [data.anting, data.aksesorisLeher, data.aksesorisTangan, data.kacamata, data.penutupKepala].filter(Boolean);
    if (positiveAccessories.length > 0) {
        parts.push(`She accessorizes with ${positiveAccessories.join(", ")}.`);
    } else {
        parts.push("She is wearing no accessories at all.");
    }

    parts.push(`Her typical expression is a ${data.ekspresi} and she has a ${data.postur} posture.`);
    if (data.bendaPendamping) parts.push(`She is often seen with ${data.bendaPendamping}.`);
    if (data.lingkungan) parts.push(`The background is ${data.lingkungan}.`);

    const visualStyle = [
        data.pencahayaan && `${data.pencahayaan} lighting`,
        data.paletWarna && `a dominant color palette of ${data.paletWarna}`
    ].filter(Boolean).join(", ");
    if(visualStyle) parts.push(`The visual style includes ${visualStyle}.`);

    parts.push("The final image must be clean and professional, with absolutely no text, watermarks, signatures, or logos of any kind.");

    let negativePromptParts = [data.promptNegatif];
    if (!data.aksesorisTangan) negativePromptParts.push('watch, bracelet, ring');
    if (!data.aksesorisLeher) negativePromptParts.push('necklace, choker');
    if (!data.anting) negativePromptParts.push('earrings');
    if (!data.penutupKepala) negativePromptParts.push('hat, cap, beanie, headband');
    if (!data.kacamata) negativePromptParts.push('glasses, sunglasses');

    const finalPrompt = parts.join(" ").replace(/,\./g, ".").replace(/\s+/g, ' ').trim();
    return `${finalPrompt} --no ${negativePromptParts.join(', ')}`;
}

const GenerateCharacterView: React.FC = () => {
    const [formData, setFormData] = useState(() => loadState('characterFormData', initialFormData));
    const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => loadState('characterAspectRatio', '9:16'));
    const [generatedImage, setGeneratedImage] = useState<string | null>(null);
    const [turnaroundImages, setTurnaroundImages] = useState<string[]>([]);
    const [isGeneratingTurnaround, setIsGeneratingTurnaround] = useState<boolean>(false);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [uploadedImage, setUploadedImage] = useState<UploadedImageFile | null>(null);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [videoUrl, setVideoUrl] = useState<string | null>(null);
    const [isVideoLoading, setIsVideoLoading] = useState<boolean>(false);
    const [videoError, setVideoError] = useState<string | null>(null);
    const [isKeySelected, setIsKeySelected] = useState<boolean>(false);
    const [modalImage, setModalImage] = useState<string | null>(null);
    const aspectRatios: AspectRatio[] = ["1:1", "16:9", "9:16", "4:3", "3:4"];

    useEffect(() => {
        saveState('characterFormData', formData);
    }, [formData]);

    useEffect(() => {
        saveState('characterAspectRatio', aspectRatio);
    }, [aspectRatio]);

    useEffect(() => {
        const checkKey = async () => {
            if (window.aistudio) {
                const hasKey = await window.aistudio.hasSelectedApiKey();
                setIsKeySelected(hasKey);
            }
        };
        checkKey();
    }, [videoError]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            logService.add('DEBUG', `User uploaded character image for analysis: ${file.name}`);
            setUploadedImage({
                file,
                preview: URL.createObjectURL(file)
            });
            setFormData(initialFormData);
        }
    };
    
    const handleImageAnalysis = async () => {
        if (!uploadedImage) {
            const errorMsg = "Please upload an image first.";
            logService.add('WARN', `Character analysis validation failed: ${errorMsg}`);
            setError(errorMsg);
            return;
        }
        logService.add('INFO', 'User initiated character image analysis.');
        setIsAnalyzing(true);
        setError(null);
        try {
            const base64Image = await fileToBase64(uploadedImage.file);
            const analysisResult = await analyzeCharacterImage({
                data: base64Image,
                mimeType: uploadedImage.file.type,
            });
            setFormData(prev => ({ ...prev, ...analysisResult }));
        } catch(err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred during analysis.');
        } finally {
            setIsAnalyzing(false);
        }
    };


    const handleGenerate = useCallback(async () => {
        logService.add('INFO', 'User initiated character generation.');
        setIsLoading(true);
        setError(null);
        setGeneratedImage(null);
        setTurnaroundImages([]);
        setVideoUrl(null);
        setVideoError(null);

        const prompt = buildCharacterPrompt(formData);
        logService.add('DEBUG', `Character prompt: ${prompt}`);

        try {
            const imageUrl = await generateImage(prompt, aspectRatio);
            setGeneratedImage(imageUrl);

            // Automatically generate 360 turnaround
            setIsGeneratingTurnaround(true);
            const parts = imageUrl.split(';base64,');
            const mimeType = parts[0].split(':')[1];
            const base64Data = parts[1];
            const generatedImagePayload = { data: base64Data, mimeType };

            const anglePrompts = ['front view', 'side profile view', 'view from behind', 'three-quarter view'];
            const newTurnaroundImages: string[] = [];
            
            for (const anglePrompt of anglePrompts) {
                try {
                    const fullAnglePrompt = `A photorealistic, 8k, full body shot, ${anglePrompt} of the character in this image. Maintain the same style, clothing, and character consistency perfectly. The character should be standing on a plain, neutral light gray studio background. Generate the image in a ${aspectRatio} aspect ratio. --no text, watermark, signature`;
                    const angleResult = await generateImageFromImages(fullAnglePrompt, [generatedImagePayload]);
                    newTurnaroundImages.push(angleResult);
                    setTurnaroundImages([...newTurnaroundImages]);
                    await delay(1000); // Add a 1-second delay between API calls to avoid rate limiting.
                } catch (loopError) {
                    const errorMsg = loopError instanceof Error ? loopError.message : 'Unknown error';
                    logService.add('ERROR', `Failed to generate turnaround angle for prompt: "${anglePrompt}". Reason: ${errorMsg}`);
                }
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An unknown error occurred.');
        } finally {
            setIsLoading(false);
            setIsGeneratingTurnaround(false);
        }
    }, [formData, aspectRatio]);

    const handleSelectKey = async () => {
        if (window.aistudio) {
            try {
                logService.add('INFO', 'User opened Veo API key selection dialog (from Character view).');
                await window.aistudio.openSelectKey();
                const hasKey = await window.aistudio.hasSelectedApiKey();
                setIsKeySelected(hasKey);
                if (hasKey) {
                    setVideoError(null);
                    logService.add('INFO', 'Veo API key selected successfully.');
                }
            } catch (e) {
                const errorMsg = "Failed to open API Key selection dialog.";
                logService.add('ERROR', errorMsg);
                setVideoError(errorMsg);
            }
        }
    };

    const handleGenerateVideo = async () => {
        if (!isKeySelected) {
            const errorMsg = "Please select an API Key for Veo before generating a video.";
            logService.add('WARN', `Character animation validation failed: ${errorMsg}`);
            setVideoError(errorMsg);
            return;
        }
        if (!generatedImage) {
            const errorMsg = "Generate an image first before creating a video.";
            logService.add('WARN', `Character animation validation failed: ${errorMsg}`);
            setVideoError(errorMsg);
            return;
        }
        
        logService.add('INFO', 'User initiated character animation.');
        setIsVideoLoading(true);
        setVideoError(null);
        setVideoUrl(null);

        try {
            const parts = generatedImage.split(';base64,');
            const mimeType = parts[0].split(':')[1];
            const base64Data = parts[1];

            const resultUrl = await generateVideoFromImage(
                `Animate this character: ${formData.namaKarakter || 'a character'}. Expression: ${formData.ekspresi}. Environment: ${formData.lingkungan}.`,
                { data: base64Data, mimeType: mimeType },
                aspectRatio as "16:9" | "9:16"
            );
            setVideoUrl(resultUrl);
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred during video generation.';
            if (errorMessage.includes("Requested entity was not found") || errorMessage.includes("404")) {
                setVideoError("Video generation failed (404 Not Found). The selected API Key might be invalid or have expired. Please select a key again.");
                setIsKeySelected(false);
            } else {
                setVideoError(errorMessage);
            }
        } finally {
            setIsVideoLoading(false);
        }
    };
    
    const handleReset = () => {
        setFormData(initialFormData);
        logService.add('INFO', 'User reset character parameters to default.');
    };
    
    const anyLoading = isLoading || isVideoLoading || isGeneratingTurnaround;
    
    const ThumbnailGrid: React.FC<{images: string[], titlePrefix: string}> = ({images, titlePrefix}) => (
         <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {images.map((src, index) => (
                <div key={index} className="relative group aspect-square">
                    <img src={src} alt={`${titlePrefix} ${index + 1}`} className="w-full h-full object-cover rounded-md" />
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => setModalImage(src)} className="p-2 bg-gray-700/80 rounded-full text-white hover:bg-gray-600 transition" title="View">
                            <EyeIcon />
                        </button>
                        <button onClick={() => downloadFile(src, `${titlePrefix.toLowerCase().replace(' ', '-')}-${index+1}.png`)} className="p-2 bg-gray-700/80 rounded-full text-white hover:bg-gray-600 transition" title="Download">
                            <DownloadIcon />
                        </button>
                    </div>
                </div>
            ))}
        </div>
    );

    return (
        <div>
            {modalImage && (
                <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4" onClick={() => setModalImage(null)}>
                    <div className="relative max-w-4xl max-h-[90vh] bg-gray-900 rounded-lg p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <img src={modalImage} alt="Preview" className="max-w-full max-h-[calc(90vh-1rem)] object-contain rounded" />
                        <button 
                            onClick={() => setModalImage(null)} 
                            className="absolute -top-2 -right-2 bg-gray-800 text-white rounded-full p-1.5 hover:bg-gray-700 transition border border-gray-600"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>
            )}
            <div className="flex items-center space-x-4 mb-2">
                <UserCircleIcon />
                <h1 className="text-2xl font-bold text-white">Generate Character</h1>
            </div>
            <p className="text-gray-400 mb-8">Create a detailed character using a wide range of parameters, or start with an image.</p>

            <div className="grid lg:grid-cols-2 gap-6">
                <div className="space-y-4">
                     <div className="bg-gray-800 p-6 rounded-xl border border-gray-700/50">
                        <h2 className="text-lg font-semibold text-white mb-3">Start with an Image (Optional)</h2>
                        <p className="text-sm text-gray-400 mb-4">Upload an image and let AI fill out the character details for you.</p>
                        <div className="flex flex-col sm:flex-row gap-4 items-center">
                            <div 
                                onClick={() => fileInputRef.current?.click()} 
                                className="w-32 h-32 bg-gray-900/50 rounded-lg border-2 border-dashed border-gray-600 flex items-center justify-center text-center text-gray-400 text-xs cursor-pointer hover:border-indigo-500 transition shrink-0"
                            >
                                {uploadedImage ? (
                                    <img src={uploadedImage.preview} alt="upload preview" className="w-full h-full object-cover rounded-md" />
                                ) : (
                                    "Click to upload"
                                )}
                            </div>
                            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
                            <div className="flex-grow flex flex-col gap-2 w-full">
                               <button 
                                onClick={handleImageAnalysis} 
                                disabled={!uploadedImage || isAnalyzing}
                                className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 disabled:cursor-not-allowed text-white font-semibold py-2 px-4 rounded-lg transition"
                                >
                                    {isAnalyzing ? "Analyzing..." : <> <SparklesIcon /> Analyze Image to Fill Form </>}
                                </button>
                               {uploadedImage && <button onClick={() => setUploadedImage(null)} className="w-full bg-gray-600 hover:bg-gray-700 text-white text-sm py-1 px-3 rounded-lg transition">Clear Image</button>}
                            </div>
                        </div>
                    </div>

                    <Accordion title="Identitas Fisik" defaultOpen>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <TextInput label="Nama Karakter" name="namaKarakter" value={formData.namaKarakter} onChange={handleChange} />
                           <SelectInput label="Jenis Kelamin" name="jenisKelamin" value={formData.jenisKelamin} onChange={handleChange}>
                               <option>Wanita</option><option>Pria</option><option>Non-biner</option>
                           </SelectInput>
                           <TextInput label="Usia" name="usia" value={formData.usia} onChange={handleChange} />
                           <TextInput label="Etnis/Ras" name="etnis" value={formData.etnis} onChange={handleChange} />
                           <TextInput label="Warna Kulit" name="warnaKulit" value={formData.warnaKulit} onChange={handleChange} />
                           <h4 className="col-span-full text-md font-semibold text-gray-300 mt-2 -mb-2">Wajah</h4>
                           <SelectInput label="Bentuk Wajah" name="bentukWajah" value={formData.bentukWajah} onChange={handleChange}>
                                <option>Oval</option><option>Bulat</option><option>Persegi</option><option>Hati</option><option>Panjang</option>
                           </SelectInput>
                           <TextInput label="Warna Mata" name="warnaMata" value={formData.warnaMata} onChange={handleChange} />
                           <TextInput label="Bentuk Mata" name="bentukMata" value={formData.bentukMata} onChange={handleChange} />
                           <TextInput label="Detail Mata (Alis, dll)" name="detailMata" value={formData.detailMata} onChange={handleChange} />
                           <TextInput label="Bentuk Hidung" name="bentukHidung" value={formData.bentukHidung} onChange={handleChange} />
                           <TextInput label="Bentuk Bibir" name="bentukBibir" value={formData.bentukBibir} onChange={handleChange} />
                        </div>
                    </Accordion>

                    <Accordion title="Rambut & Tubuh">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <h4 className="col-span-full text-md font-semibold text-gray-300 -mb-2">Rambut</h4>
                            <TextInput label="Warna Rambut" name="warnaRambut" value={formData.warnaRambut} onChange={handleChange} />
                            <TextInput label="Panjang Rambut" name="panjangRambut" value={formData.panjangRambut} onChange={handleChange} />
                            <TextInput label="Gaya Rambut" name="gayaRambut" value={formData.gayaRambut} onChange={handleChange} />
                            <TextInput label="Detail Gaya Rambut" name="detailGaya" value={formData.detailGaya} onChange={handleChange} />
                            <h4 className="col-span-full text-md font-semibold text-gray-300 mt-2 -mb-2">Tubuh</h4>
                            <TextInput label="Tinggi Badan" name="tinggiBadan" value={formData.tinggiBadan} onChange={handleChange} />
                            <TextInput label="Bentuk Tubuh" name="bentukTubuh" value={formData.bentukTubuh} onChange={handleChange} />
                            <TextInput label="Tato" name="tato" value={formData.tato} onChange={handleChange} />
                            <TextInput label="Tanda Lahir" name="tandaLahir" value={formData.tandaLahir} onChange={handleChange} />
                        </div>
                    </Accordion>

                    <Accordion title="Pakaian & Aksesori">
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <TextInput label="Gaya Pakaian Umum" name="gayaPakaian" value={formData.gayaPakaian} onChange={handleChange} className="md:col-span-2" />
                           <TextInput label="Atasan (Top)" name="atasan" value={formData.atasan} onChange={handleChange} />
                           <TextInput label="Bawahan (Bottom)" name="bawahan" value={formData.bawahan} onChange={handleChange} />
                           <TextInput label="Outerwear (Luaran)" name="outerwear" value={formData.outerwear} onChange={handleChange} />
                           <TextInput label="Alas Kaki" name="alasKaki" value={formData.alasKaki} onChange={handleChange} />
                           <h4 className="col-span-full text-md font-semibold text-gray-300 mt-2 -mb-2">Aksesori</h4>
                           <TextInput label="Anting" name="anting" value={formData.anting} onChange={handleChange} placeholder="e.g., small gold hoops" />
                           <TextInput label="Aksesori Leher" name="aksesorisLeher" value={formData.aksesorisLeher} onChange={handleChange} placeholder="e.g., silver chain necklace" />
                           <TextInput label="Aksesori Tangan" name="aksesorisTangan" value={formData.aksesorisTangan} onChange={handleChange} placeholder="e.g., leather watch, beaded bracelets" />
                           <TextInput label="Penutup Kepala" name="penutupKepala" value={formData.penutupKepala} onChange={handleChange} placeholder="e.g., black baseball cap" />
                           <TextInput label="Kacamata" name="kacamata" value={formData.kacamata} onChange={handleChange} className="md:col-span-2" placeholder="e.g., aviator sunglasses" />
                       </div>
                    </Accordion>
                     <Accordion title="Gaya Visual & Konteks">
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <SelectInput label="Gaya Seni" name="gayaSeni" value={formData.gayaSeni} onChange={handleChange}>
                                <option>Fotorealistik</option><option>Anime</option><option>Lukisan Digital</option><option>Kartun</option><option>Fantasi</option>
                           </SelectInput>
                           <SelectInput label="Kualitas & Resolusi" name="kualitas" value={formData.kualitas} onChange={handleChange}>
                               <option>8K, sangat detail</option><option>4K, detail</option><option>HD</option>
                           </SelectInput>
                            <SelectInput label="Tipe Pencahayaan" name="pencahayaan" value={formData.pencahayaan} onChange={handleChange}>
                                <option>Cahaya sore keemasan</option><option>Sinematik</option><option>Studio light</option><option>Neon</option><option>Rembrandt lighting</option>
                           </SelectInput>
                           <SelectInput label="Tipe Shot" name="tipeShot" value={formData.tipeShot} onChange={handleChange}>
                               <option>Medium shot</option><option>Close-up</option><option>Full body shot</option><option>Potrait</option>
                           </SelectInput>
                           <TextInput label="Lingkungan/Latar" name="lingkungan" value={formData.lingkungan} onChange={handleChange} className="md:col-span-2"/>
                       </div>
                    </Accordion>
                     <Accordion title="Prompt Negatif">
                        <textarea name="promptNegatif" value={formData.promptNegatif} onChange={handleChange} rows={3} className="w-full bg-gray-900/50 rounded-md px-3 py-2 text-gray-200 border border-gray-600 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-sm" />
                    </Accordion>
                </div>
                <div className="space-y-4">
                    <button
                        onClick={handleReset}
                        className="w-full bg-gray-600 hover:bg-gray-700 text-white font-semibold py-2.5 px-4 rounded-lg transition flex items-center justify-center gap-2"
                    >
                        <RefreshIcon />
                        Reset Parameters
                    </button>
                     <div className="bg-gray-800 p-4 rounded-xl border border-gray-700/50">
                        <label className="block text-sm font-medium text-gray-300 mb-3">Aspect Ratio</label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-5 gap-3">
                            {aspectRatios.map(ar => (
                                <button key={ar} onClick={() => setAspectRatio(ar)} className={`py-2 px-4 rounded-lg font-semibold text-sm transition ${aspectRatio === ar ? 'bg-indigo-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}>
                                    {ar}
                                </button>
                            ))}
                        </div>
                    </div>
                     <button onClick={handleGenerate} disabled={anyLoading} className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition flex items-center justify-center">
                         {isLoading ? 'Generating Character...' : isGeneratingTurnaround ? 'Generating Turnaround...' : isVideoLoading ? 'Animating...' : 'Generate Character'}
                     </button>
                    {error && <div className="text-red-400 bg-red-900/50 p-3 rounded-lg">{error}</div>}
                    
                    <div className="bg-gray-800 p-4 rounded-xl border border-gray-700/50 flex flex-col min-h-[600px]">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-semibold text-white">Result</h3>
                             <div className="flex items-center gap-2">
                                {generatedImage && !anyLoading && !videoUrl && (
                                    <>
                                        <button onClick={() => downloadFile(generatedImage, `render-mova-char-${Date.now()}.png`)} title="Save Image" className="flex items-center gap-2 bg-gray-700 hover:bg-gray-600 text-white font-semibold p-2 rounded-lg text-sm transition">
                                            <DownloadIcon />
                                        </button>
                                        <button onClick={handleGenerate} disabled={anyLoading} title="Regenerate" className="flex items-center gap-2 bg-gray-700 hover:bg-gray-600 text-white font-semibold p-2 rounded-lg text-sm transition">
                                            <RefreshIcon />
                                        </button>
                                    </>
                                )}
                                {videoUrl && !isVideoLoading && (
                                     <button onClick={() => downloadFile(videoUrl, `render-mova-char-video-${Date.now()}.mp4`)} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-1.5 px-3 rounded-lg text-sm transition">
                                        <DownloadIcon />
                                        Save Video
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="flex-grow flex items-center justify-center relative flex-col">
                        {isLoading ? (
                             <div className="flex items-center justify-center h-full w-full">
                               <div className="animate-pulse flex items-center justify-center bg-gray-700 rounded-lg w-full max-w-sm aspect-auto">
                                 <ImageIcon />
                               </div>
                             </div>
                        ) : generatedImage ? (
                            <div className="w-full flex-1 flex flex-col gap-4">
                                <div className="flex-grow contents">
                                    <img src={generatedImage} alt="Generated character" className="rounded-lg object-contain w-full max-h-[450px]" />
                                </div>
                                
                                <div className="mt-4 p-4 border-t-2 border-dashed border-gray-700">
                                    {(isGeneratingTurnaround || turnaroundImages.length > 0) ? (
                                        <>
                                            <h4 className="text-md font-semibold text-center text-white mb-3 flex items-center justify-center gap-2"><CameraIcon /> 360° Turnaround</h4>
                                            {isGeneratingTurnaround && turnaroundImages.length === 0 ? (
                                                <div className="flex items-center justify-center text-gray-400">
                                                    <svg className="animate-spin h-5 w-5 mr-2" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                                    <span>Generating views...</span>
                                                </div>
                                            ) : (
                                                <ThumbnailGrid images={turnaroundImages} titlePrefix="Turnaround View" />
                                            )}
                                        </>
                                    ) : videoUrl ? (
                                        <video src={videoUrl} controls autoPlay loop className="rounded-lg w-full" />
                                    ) : (
                                        <div className="w-full">
                                            <h4 className="text-md font-semibold text-center text-white mb-3">Animate with Veo 3.1</h4>
                                            {!isKeySelected ? (
                                                 <button onClick={handleSelectKey} className="w-full bg-yellow-500 hover:bg-yellow-600 text-black font-bold py-2.5 px-4 rounded-lg transition">Select API Key for Veo</button>
                                            ) : (
                                                 <button onClick={handleGenerateVideo} disabled={!['16:9', '9:16'].includes(aspectRatio) || isVideoLoading} className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-500 disabled:cursor-not-allowed text-white font-bold py-2.5 px-4 rounded-lg transition" title={!['16:9', '9:16'].includes(aspectRatio) ? "Video generation only available for 16:9 or 9:16 aspect ratios" : "Animate Character"}>
                                                    <VideoIcon /> Generate Video
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                                {videoError && <div className="mt-2 text-red-400 text-xs bg-red-900/50 p-2 rounded-lg">{videoError}</div>}
                            </div>
                        ) : (
                            <div className="flex items-center justify-center h-full text-gray-500 text-center p-4">
                               <p>Generated character will appear here.</p>
                            </div>
                        )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default GenerateCharacterView;