import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAdminAuth } from './AdminAuthContext';

export default function ProtectedRoute({ children }) {
    const { token, ready } = useAdminAuth();
    if (!ready) {
        return <div className="adm-loading-screen"><div className="img-uploader-spinner" /></div>;
    }
    if (!token) {
        return <Navigate to="/admin/login" replace />;
    }
    return children;
}
