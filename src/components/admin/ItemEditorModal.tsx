import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { db } from '../../firebase';
import { doc, addDoc, setDoc, collection, deleteField } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';

export type FieldConfig = {
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'image' | 'image-gallery' | 'select';
  options?: { label: string; value: string }[];
  placeholder?: string;
  helperText?: string;
  required?: boolean;
};

interface ItemEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  collectionName: string;
  docId?: string | null;
  initialData?: any;
  fields: FieldConfig[];
  onSuccess?: () => void;
}

export const getDisplayImageUrl = (val: any): string => {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    return val.desktop || val.foldable || val.mobile || '';
  }
  return '';
};

const IMAGE_EXTENSION_REGEX = /\.(jpe?g|png|gif|webp|avif|heic|heif|bmp|svg|tiff?|ico|jfif|pjpeg|pjp|dng|raw)$/i;
const HEIC_REGEX = /\.(heic|heif)$/i;

const isSupportedImageFile = (file: File): boolean => {
  if (file.type) {
    if (file.type.startsWith('image/')) return true;
    // Some Android file managers / cloud providers omit or use generic octet-stream MIME types
    if (file.type === 'application/octet-stream' && IMAGE_EXTENSION_REGEX.test(file.name)) return true;
    return false;
  }
  // If browser doesn't report MIME type, allow known image extensions or extensionless mobile URIs
  return IMAGE_EXTENSION_REGEX.test(file.name) || !file.name.includes('.');
};

// Fast 1-pass canvas resize for decodable images > 2.5MB; instant bypass for <= 2.5MB or HEIC/HEIF
const prepareImageQuickly = async (file: File): Promise<Blob | File> => {
  if (
    file.size <= 2.5 * 1024 * 1024 ||
    file.type === 'image/heic' ||
    file.type === 'image/heif' ||
    HEIC_REGEX.test(file.name)
  ) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1920;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => resolve(blob || file),
          'image/jpeg',
          0.85
        );
      } else {
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
};

interface UploadProgressEntry {
  fieldName: string;
  fileName: string;
  progress: number;
}

const ItemEditorModal: React.FC<ItemEditorModalProps> = ({
  isOpen,
  onClose,
  title,
  collectionName,
  docId,
  initialData,
  fields,
  onSuccess
}) => {
  const [formData, setFormData] = useState<any>({});
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [uploadProgress, setUploadProgress] = useState<{ [key: string]: UploadProgressEntry }>({});
  const [dragActiveField, setDragActiveField] = useState<string | null>(null);
  const [urlInputField, setUrlInputField] = useState<string | null>(null);
  const [urlInputValue, setUrlInputValue] = useState<string>('');
  const activeDocId = useRef<string | null>(docId || null);
  const { isAdmin } = useAuth();

  useEffect(() => {
    if (isOpen) {
      setFormData(initialData || {});
      activeDocId.current = docId || null;
      setError(null);
      setSaveStatus('idle');
      setUploadProgress({});
      setDragActiveField(null);
      setUrlInputField(null);
      setUrlInputValue('');
    }
  }, [isOpen, docId, initialData]);

  const handleSave = async () => {
    if (!isAdmin) {
      setError("Unauthorized: Only admins can perform this action.");
      return;
    }

    // Validate required fields
    for (const field of fields) {
      const val = formData[field.name];
      if (field.required && (!val || (typeof val === 'string' && val.trim() === ''))) {
        setError(`"${field.label}" is required.`);
        return;
      }
    }
    
    setSaveStatus('saving');
    setError(null);
    try {
      const targetId = activeDocId.current || docId;
      const dataToSave = { ...formData };
      delete dataToSave.id;

      // Firestore addDoc does not accept deleteField() sentinels on new documents
      if (!targetId) {
        Object.keys(dataToSave).forEach((key) => {
          if (dataToSave[key] && typeof dataToSave[key] === 'object' && dataToSave[key]._methodName === 'deleteField') {
            delete dataToSave[key];
          }
        });
      }

      const savePromise = (async () => {
        if (targetId) {
          await setDoc(doc(db, collectionName, targetId), dataToSave, { merge: true });
          if (!activeDocId.current) activeDocId.current = targetId;
        } else {
          const newDoc = await addDoc(collection(db, collectionName), dataToSave);
          activeDocId.current = newDoc.id;
        }
      })();

      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error("Save operation timed out. Please check your connection and Firestore permissions.")), 8000);
      });

      await Promise.race([savePromise, timeoutPromise]);

      setSaveStatus('saved');
      setTimeout(() => {
        setSaveStatus('idle');
        if (onSuccess) onSuccess();
        onClose();
      }, 150);
    } catch (err: any) {
      console.error("Save failed:", err);
      setError(err.message || "Failed to save.");
      setSaveStatus('idle');
    }
  };

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setError(null);
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const applyUploadedUrl = (url: string, fieldName: string, isGallery: boolean) => {
    if (isGallery) {
      setFormData((prev: any) => {
        const arr = prev[fieldName] ? (Array.isArray(prev[fieldName]) ? prev[fieldName] : [prev[fieldName]]) : [];
        return {
          ...prev,
          [fieldName]: [...arr, url]
        };
      });
    } else {
      setFormData((prev: any) => ({ ...prev, [fieldName]: url }));
    }
  };

  const handleImageUpload = async (file: File, fieldName: string, isGallery: boolean) => {
    if (!isSupportedImageFile(file)) {
      setError(`Unsupported file "${file.name}". Please select an image (JPG, PNG, WEBP, HEIC, GIF, etc.).`);
      return;
    }

    const safeName = file.name || `image-${Date.now()}.png`;
    const uploadId = `${fieldName}::${safeName}::${Date.now()}::${Math.random().toString(36).slice(2, 7)}`;

    try {
      setError(null);
      setUploadProgress(prev => ({
        ...prev,
        [uploadId]: { fieldName, fileName: safeName, progress: 5 }
      }));

      // Fast preparation (< 50ms)
      const fileToUpload = await prepareImageQuickly(file);

      // Real-time XMLHttpRequest upload for instant response
      const downloadURL = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', 'https://api.cloudinary.com/v1_1/dgssrfsli/image/upload', true);

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percent = Math.round((event.loaded / event.total) * 98);
            setUploadProgress(prev => {
              if (!prev[uploadId]) return prev;
              return {
                ...prev,
                [uploadId]: { ...prev[uploadId], progress: Math.max(percent, 5) }
              };
            });
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const res = JSON.parse(xhr.responseText);
              resolve(res.secure_url);
            } catch {
              reject(new Error('Invalid Cloudinary response'));
            }
          } else {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        };

        xhr.onerror = () => reject(new Error('Network error during upload'));

        const formDataToUpload = new FormData();
        formDataToUpload.append('file', fileToUpload, safeName);
        formDataToUpload.append('upload_preset', 'vbassociate');
        xhr.send(formDataToUpload);
      });

      setUploadProgress(prev => {
        const next = { ...prev };
        delete next[uploadId];
        return next;
      });

      applyUploadedUrl(downloadURL, fieldName, isGallery);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Image upload failed');
      setUploadProgress(prev => {
        const next = { ...prev };
        delete next[uploadId];
        return next;
      });
    }
  };

  const handleFilesBatch = (fileList: FileList | File[], fieldName: string, isGallery: boolean) => {
    const files = Array.from(fileList);
    const filesToProcess = isGallery ? files : files.slice(0, 1);
    filesToProcess.forEach((file) => {
      handleImageUpload(file, fieldName, isGallery);
    });
  };

  const handleImageSelection = (e: React.ChangeEvent<HTMLInputElement>, fieldName: string, isGallery: boolean) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFilesBatch(e.target.files, fieldName, isGallery);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, fieldName: string, isGallery: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActiveField(null);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesBatch(e.dataTransfer.files, fieldName, isGallery);
      return;
    }

    const uri = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (uri && /^https?:\/\//i.test(uri.trim())) {
      setError(null);
      applyUploadedUrl(uri.trim(), fieldName, isGallery);
    }
  };

  const handlePasteFromClipboard = async (fieldName: string, isGallery: boolean) => {
    try {
      setError(null);
      if (!navigator.clipboard || !navigator.clipboard.read) {
        setError('Use Ctrl+V / Cmd+V or long-press Paste inside the URL option if clipboard button is unsupported on this browser.');
        return;
      }
      const clipboardItems = await navigator.clipboard.read();
      let foundImage = false;
      for (const item of clipboardItems) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const ext = imageType.split('/')[1] || 'png';
          const file = new File([blob], `clipboard-${Date.now()}.${ext}`, { type: imageType });
          handleImageUpload(file, fieldName, isGallery);
          foundImage = true;
          if (!isGallery) break;
        }
      }
      if (!foundImage && navigator.clipboard.readText) {
        const text = (await navigator.clipboard.readText()).trim();
        if (/^https?:\/\//i.test(text)) {
          applyUploadedUrl(text, fieldName, isGallery);
          foundImage = true;
        }
      }
      if (!foundImage) {
        setError('No image or image link found in clipboard.');
      }
    } catch {
      setError('Clipboard access was denied. You can press Ctrl+V / Cmd+V directly or choose from Gallery / All Files.');
    }
  };

  const handleModalPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const activeTag = (document.activeElement?.tagName || '').toLowerCase();
    if (activeTag === 'input' || activeTag === 'textarea') return;

    const imageField = fields.find((f) => f.type === 'image-gallery' || f.type === 'image');
    if (!imageField) return;

    const items = e.clipboardData?.items;
    if (!items) return;

    const pastedFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) pastedFiles.push(file);
      }
    }

    if (pastedFiles.length > 0) {
      e.preventDefault();
      handleFilesBatch(pastedFiles, imageField.name, imageField.type === 'image-gallery');
    }
  };

  const handleAddImageUrl = (fieldName: string, isGallery: boolean) => {
    const trimmed = urlInputValue.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      setError('Please enter a valid image URL starting with http:// or https://');
      return;
    }
    setError(null);
    applyUploadedUrl(trimmed, fieldName, isGallery);
    setUrlInputValue('');
    setUrlInputField(null);
  };

  const removeGalleryImage = (fieldName: string, indexToRemove: number) => {
    setFormData((prev: any) => {
      const arr = prev[fieldName] ? (Array.isArray(prev[fieldName]) ? prev[fieldName] : [prev[fieldName]]) : [];
      return {
        ...prev,
        [fieldName]: arr.filter((_: any, i: number) => i !== indexToRemove)
      };
    });
  };

  const removeSingleImage = (fieldName: string) => {
    setFormData((prev: any) => {
      const newData = { ...prev };
      newData[fieldName] = deleteField();
      return newData;
    });
  };

  const renderImageUploadControls = (fieldName: string, isGallery: boolean) => {
    const fieldUploads = Object.entries(uploadProgress).filter(([, item]) => item.fieldName === fieldName);
    const isDragging = dragActiveField === fieldName;
    const isUrlOpen = urlInputField === fieldName;

    return (
      <div className="flex flex-col gap-3">
        {/* Active Uploads scoped to this field */}
        {fieldUploads.map(([uploadId, item]) => (
          <div key={uploadId} className="flex flex-col gap-1">
            <div className="flex justify-between text-[11px] text-on-surface-variant font-medium">
              <span className="truncate max-w-[75%]">{item.fileName}</span>
              <span>{item.progress}%</span>
            </div>
            <div className="w-full bg-surface-variant rounded-full h-2 overflow-hidden">
              <div className="bg-primary h-2 rounded-full transition-all duration-150" style={{ width: `${item.progress}%` }} />
            </div>
          </div>
        ))}

        {/* Universal Multi-Source Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (dragActiveField !== fieldName) setDragActiveField(fieldName);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragActiveField(null);
          }}
          onDrop={(e) => handleDrop(e, fieldName, isGallery)}
          className={`rounded-xl border-2 border-dashed p-3.5 sm:p-4 transition-colors ${
            isDragging
              ? 'border-primary bg-primary/10'
              : 'border-outline/30 bg-surface-variant/30 hover:border-outline/50'
          }`}
        >
          <p className="text-xs text-on-surface-variant/80 mb-3 text-center">
            Choose from Photo Library (Recents &amp; Liked), browse any device/cloud folder, take a photo, drag &amp; drop, or paste.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {/* 1. Native Photo Library / Gallery (Recents, Favorites/Liked, Albums) */}
            <label className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer text-center shadow-sm">
              <span className="material-symbols-outlined text-[16px]">photo_library</span>
              <span>Photos / Liked</span>
              <input
                type="file"
                accept="image/*"
                multiple={isGallery}
                onChange={(e) => handleImageSelection(e, fieldName, isGallery)}
                className="sr-only"
              />
            </label>

            {/* 2. Unrestricted System File Picker (All Folders, Drive, iCloud, WhatsApp, Downloads, SD Card) */}
            <label className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-surface-variant border border-outline/30 text-on-surface text-xs font-semibold hover:bg-surface-variant/80 transition-colors cursor-pointer text-center">
              <span className="material-symbols-outlined text-[16px]">folder_open</span>
              <span>All Files / Drive</span>
              <input
                type="file"
                multiple={isGallery}
                onChange={(e) => handleImageSelection(e, fieldName, isGallery)}
                className="sr-only"
              />
            </label>

            {/* 3. Direct Mobile Camera */}
            <label className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-surface-variant border border-outline/30 text-on-surface text-xs font-semibold hover:bg-surface-variant/80 transition-colors cursor-pointer text-center">
              <span className="material-symbols-outlined text-[16px]">photo_camera</span>
              <span>Camera</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleImageSelection(e, fieldName, isGallery)}
                className="sr-only"
              />
            </label>

            {/* 4. Clipboard Paste */}
            <button
              type="button"
              onClick={() => handlePasteFromClipboard(fieldName, isGallery)}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-surface-variant border border-outline/30 text-on-surface text-xs font-semibold hover:bg-surface-variant/80 transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">content_paste</span>
              <span>Paste Image</span>
            </button>

            {/* 5. Direct Image URL */}
            <button
              type="button"
              onClick={() => {
                setUrlInputField(isUrlOpen ? null : fieldName);
                setUrlInputValue('');
              }}
              className={`col-span-2 sm:col-span-2 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                isUrlOpen
                  ? 'bg-primary/15 border-primary text-primary'
                  : 'bg-surface-variant border-outline/30 text-on-surface hover:bg-surface-variant/80'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">link</span>
              <span>{isUrlOpen ? 'Close Image Link' : 'Paste Image URL'}</span>
            </button>
          </div>

          {isUrlOpen && (
            <div className="mt-3 flex gap-2">
              <input
                type="url"
                value={urlInputValue}
                onChange={(e) => setUrlInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddImageUrl(fieldName, isGallery);
                  }
                }}
                placeholder="https://example.com/photo.jpg"
                className="flex-1 bg-surface border border-outline/30 rounded-lg px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
              />
              <button
                type="button"
                onClick={() => handleAddImageUrl(fieldName, isGallery)}
                className="px-4 py-2 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Add
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            onPaste={handleModalPaste}
            className="bg-surface w-full max-w-2xl rounded-2xl shadow-2xl border border-outline/20 overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Header */}
            <div className="p-6 border-b border-outline/10 flex justify-between items-center bg-surface-variant/50">
              <div className="flex items-center gap-4">
                <h2 className="text-xl font-bold font-display uppercase tracking-tight">{title}</h2>
                {saveStatus === 'saving' && <span className="text-xs text-primary font-medium animate-pulse">Saving...</span>}
                {saveStatus === 'saved' && <span className="text-xs text-green-500 font-medium">All changes saved</span>}
              </div>
              <button onClick={() => { if(onSuccess) onSuccess(); onClose(); }} className="text-on-surface-variant hover:text-on-surface">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            {/* Form Body */}
            <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-6">
              {error && (
                <div className="p-3 bg-red-500/10 text-red-500 rounded-lg text-sm flex items-center justify-between gap-2">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    className="text-red-500 hover:opacity-70 flex-shrink-0"
                    title="Dismiss error"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
                </div>
              )}

              {fields.map((field) => (
                <div key={field.name} className="flex flex-col gap-2">
                  <div className="flex flex-col">
                    <label className="text-sm font-semibold uppercase tracking-wider text-on-surface-variant">
                      {field.label}
                    </label>
                    {field.helperText && (
                      <p className="text-xs text-on-surface-variant/70 mt-0.5">{field.helperText}</p>
                    )}
                  </div>
                  
                  {field.type === 'text' && (
                    <input
                      type="text"
                      name={field.name}
                      value={formData[field.name] || ''}
                      onChange={handleChange}
                      placeholder={field.placeholder || ''}
                      required={field.required}
                      className={`bg-surface-variant border ${field.required && !formData[field.name] ? 'border-red-500/50' : 'border-outline/20'} rounded-lg p-3 text-on-surface focus:outline-none focus:border-primary transition-colors`}
                    />
                  )}

                  {field.type === 'textarea' && (
                    <textarea
                      name={field.name}
                      value={formData[field.name] || ''}
                      onChange={handleChange}
                      placeholder={field.placeholder || ''}
                      required={field.required}
                      rows={4}
                      className={`bg-surface-variant border ${field.required && !formData[field.name] ? 'border-red-500/50' : 'border-outline/20'} rounded-lg p-3 text-on-surface focus:outline-none focus:border-primary transition-colors resize-none`}
                    />
                  )}

                  {field.name === 'status' ? (
                    <div className={`grid gap-2.5 ${field.options && field.options.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
                      {(field.options || [
                        { value: 'Live', label: 'Live (Available)' },
                        { value: 'Booked', label: 'Booked' },
                        { value: 'Sold', label: 'Sold' },
                        { value: 'none', label: 'Hide Stamp' },
                      ]).map((st) => {
                        const valLower = st.value.toLowerCase();
                        const color = valLower === 'live'
                          ? 'border-[#1B3B2B] bg-[#1B3B2B]/10 text-[#1B3B2B] dark:text-emerald-400'
                          : valLower === 'booked'
                          ? 'border-[#5E2C14] bg-[#5E2C14]/10 text-[#5E2C14] dark:text-amber-500'
                          : valLower === 'sold'
                          ? 'border-[#4E121B] bg-[#4E121B]/10 text-[#4E121B] dark:text-red-400'
                          : 'border-outline/40 bg-surface-variant text-on-surface-variant';
                        const dot = valLower === 'live'
                          ? 'bg-[#1B3B2B] dark:bg-emerald-400'
                          : valLower === 'booked'
                          ? 'bg-[#5E2C14] dark:bg-amber-500'
                          : valLower === 'sold'
                          ? 'bg-[#4E121B] dark:bg-red-400'
                          : 'bg-neutral-400';

                        const currentVal = formData['status'] !== undefined ? formData['status'] : (field.options?.[0]?.value || 'none');
                        const isSelected = currentVal.toLowerCase() === st.value.toLowerCase() ||
                          (st.value === 'none' && (!currentVal || currentVal === 'none'));
                        return (
                          <button
                            key={st.value}
                            type="button"
                            onClick={() => {
                              setFormData((prev: any) => ({ ...prev, status: st.value }));
                            }}
                            className={`flex items-center justify-between p-3 rounded-xl border-2 font-bold text-xs transition-all cursor-pointer ${
                              isSelected
                                ? `${color} shadow-sm ring-2 ring-primary/40 scale-[1.02]`
                                : 'border-outline/20 hover:border-outline/50 bg-surface-variant/40 text-on-surface/70'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className={`w-2.5 h-2.5 rounded-full ${dot}`} />
                              <span>{st.label}</span>
                            </div>
                            {isSelected && <span className="text-xs font-black">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                  ) : field.type === 'select' ? (
                    <select
                      name={field.name}
                      value={formData[field.name] !== undefined ? formData[field.name] : ((field.options && field.options[0]?.value) || '')}
                      onChange={handleChange}
                      className="bg-surface-variant border border-outline/20 rounded-lg p-3 text-on-surface focus:outline-none focus:border-primary transition-colors cursor-pointer"
                    >
                      {field.options?.map((opt) => (
                        <option key={opt.value} value={opt.value} className="bg-surface text-on-surface">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : null}

                  {/* Single Image Upload */}
                  {field.type === 'image' && (
                    <div className="flex flex-col gap-3">
                      {getDisplayImageUrl(formData[field.name]) && (
                        <div className="relative w-full h-52 rounded-xl overflow-hidden border border-outline/20 group bg-black/10">
                          <img
                            src={getDisplayImageUrl(formData[field.name])}
                            alt="Preview"
                            className="w-full h-full object-cover"
                          />
                          <button 
                            type="button"
                            onClick={() => removeSingleImage(field.name)}
                            className="absolute top-2 right-2 bg-red-500 text-white p-1.5 rounded-full shadow-lg transition-transform hover:scale-110"
                            title="Remove Image"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                          </button>
                        </div>
                      )}

                      {renderImageUploadControls(field.name, false)}
                    </div>
                  )}

                  {/* Image Gallery Upload */}
                  {field.type === 'image-gallery' && (
                    <div className="flex flex-col gap-4">
                      {Array.isArray(formData[field.name]) ? (
                        formData[field.name].length > 0 && (
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                            {formData[field.name].map((itemVal: any, i: number) => (
                              <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-outline/20 group">
                                <img src={getDisplayImageUrl(itemVal)} alt={`Gallery ${i}`} className="w-full h-full object-cover" />
                                <button 
                                  type="button"
                                  onClick={() => removeGalleryImage(field.name, i)}
                                  className="absolute top-2 right-2 bg-red-500 text-white p-1.5 rounded-full shadow-lg transition-transform hover:scale-110"
                                  title="Remove Image"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                </button>
                              </div>
                            ))}
                          </div>
                        )
                      ) : getDisplayImageUrl(formData[field.name]) ? (
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                          <div className="relative aspect-square rounded-lg overflow-hidden border border-outline/20 group">
                            <img src={getDisplayImageUrl(formData[field.name])} alt="Gallery 0" className="w-full h-full object-cover" />
                            <button 
                              type="button"
                              onClick={() => removeGalleryImage(field.name, 0)}
                              className="absolute top-2 right-2 bg-red-500 text-white p-1.5 rounded-full shadow-lg transition-transform hover:scale-110"
                              title="Remove Image"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                          </div>
                        </div>
                      ) : null}

                      {renderImageUploadControls(field.name, true)}
                    </div>
                  )}
                </div>
              ))}
            </div>
            
            {/* Footer */}
            <div className="p-6 border-t border-outline/10 flex justify-end gap-4">
              <button
                onClick={() => onClose()}
                className="px-6 py-2 rounded-full border border-outline/20 text-on-surface font-medium hover:bg-surface-variant transition-colors"
                disabled={saveStatus === 'saving'}
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saveStatus === 'saving' || Object.keys(uploadProgress).length > 0 || !!error}
                className="px-6 py-2 rounded-full bg-primary text-on-primary font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {saveStatus === 'saving' ? 'Saving...' : Object.keys(uploadProgress).length > 0 ? 'Uploading...' : 'Save Changes'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default ItemEditorModal;
