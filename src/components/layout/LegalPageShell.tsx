import React from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/constants';

export function LegalPageShell(props: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="mb-6">
          <Link
            to={ROUTES.HOME}
            className="text-sm text-gray-600 dark:text-gray-300 hover:underline"
          >
            ← Back to app
          </Link>
        </div>

        <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">{props.title}</h1>
        <div className="mt-6 space-y-4 text-sm leading-6 text-gray-700 dark:text-gray-200">
          {props.children}
        </div>
      </div>
    </div>
  );
}






















