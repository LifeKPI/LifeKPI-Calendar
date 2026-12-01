import emailjs from '@emailjs/browser';

// EmailJS configuration
export const initEmailJS = () => {
  const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;
  if (publicKey) {
    emailjs.init(publicKey);
  }
};

export const sendVerificationEmail = async (
  email: string,
  code: string
): Promise<void> => {
  const serviceId = import.meta.env.VITE_EMAILJS_SERVICE_ID;
  const templateId = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
  const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

  if (!serviceId || !templateId || !publicKey) {
    throw new Error('EmailJS is not configured. Please set up environment variables.');
  }

  try {
    await emailjs.send(serviceId, templateId, {
      to_email: email,
      verification_code: code,
      to_name: email.split('@')[0],
    });
  } catch (error) {
    console.error('EmailJS error:', error);
    throw new Error('Failed to send verification email');
  }
};































