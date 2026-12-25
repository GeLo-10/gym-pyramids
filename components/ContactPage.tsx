import React from 'react';
import { Mail, Phone, Instagram } from 'lucide-react';

const ContactPage: React.FC = () => {
    return (
        <div className="min-h-screen pt-32 pb-24 px-6 animate-in fade-in duration-700 flex justify-center">
            <div className="max-w-4xl w-full">
                <div className="mb-16 text-left">
                    <h1 className="text-4xl md:text-5xl font-display font-black text-white mb-4">Get In Touch</h1>
                    <p className="text-zinc-400">Reach us on Instagram, by phone, or by email — our team responds quickly.</p>
                    <div className="w-16 h-[2px] bg-amber-500 mt-8"></div>
                </div>

                <div className="space-y-8">
                    {/* Instagram */}
                    <div className="flex items-center gap-6 bg-zinc-950 border border-zinc-800 rounded-2xl p-6 hover:border-amber-500/40 transition-colors">
                        <div className="w-12 h-12 bg-zinc-900 rounded-full flex-shrink-0 flex items-center justify-center border border-zinc-800">
                            <Instagram className="w-5 h-5 text-amber-500" />
                        </div>
                        <div>
                            <h3 className="text-white font-bold mb-1">Instagram</h3>
                            <a
                                href="https://www.instagram.com/gympyramids"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-amber-400 hover:text-amber-300 text-sm transition-colors"
                            >
                                @gympyramids
                            </a>
                        </div>
                    </div>

                    {/* Email */}
                    <div className="flex items-center gap-6 bg-zinc-950 border border-zinc-800 rounded-2xl p-6 hover:border-amber-500/40 transition-colors">
                        <div className="w-12 h-12 bg-zinc-900 rounded-full flex-shrink-0 flex items-center justify-center border border-zinc-800">
                            <Mail className="w-5 h-5 text-amber-500" />
                        </div>
                        <div>
                            <h3 className="text-white font-bold mb-1">Email Us</h3>
                            <a href="mailto:support@gympyramids.com" className="block text-amber-400 hover:text-amber-300 text-sm transition-colors">support@gympyramids.com</a>
                            <a href="mailto:sales@gympyramids.com" className="block text-amber-400 hover:text-amber-300 text-sm transition-colors mt-1">sales@gympyramids.com</a>
                        </div>
                    </div>

                    {/* Phone */}
                    <div className="flex items-center gap-6 bg-zinc-950 border border-zinc-800 rounded-2xl p-6 hover:border-amber-500/40 transition-colors">
                        <div className="w-12 h-12 bg-zinc-900 rounded-full flex-shrink-0 flex items-center justify-center border border-zinc-800">
                            <Phone className="w-5 h-5 text-amber-500" />
                        </div>
                        <div>
                            <h3 className="text-white font-bold mb-1">Phone Line</h3>
                            <a href="tel:+201234567890" className="text-amber-400 hover:text-amber-300 text-sm transition-colors">+20 123 456 7890</a>
                            <p className="text-zinc-600 text-[10px] uppercase tracking-wider mt-1">Available 09:00 - 18:00</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ContactPage;