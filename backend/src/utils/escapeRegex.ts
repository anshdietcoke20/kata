// "c++ (live)" -> "c\+\+ \(live\)": user text is matched literally, never run as a regex
export const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
