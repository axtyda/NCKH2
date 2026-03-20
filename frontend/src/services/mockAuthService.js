/**
 * Mock Auth Service - Bypass authentication for development
 */
class MockAuthService {
  constructor() {
    this.token = 'mock-jwt-token-for-development';
    this.user = {
      admin_id: 'admin-001',
      user_name: 'admin',
      role: 'admin',
      super_admin: true
    };
  }

  // Simulate login
  async login(credentials) {
    // Mock successful login
    return {
      success: true,
      data: {
        token: this.token,
        admin_id: this.user.admin_id,
        user_name: this.user.user_name,
        role: this.user.role,
        super_admin: this.user.super_admin
      }
    };
  }

  // Get current user
  getCurrentUser() {
    return this.user;
  }

  // Check if authenticated
  isAuthenticated() {
    return true; // Always true for mock
  }

  // Get token
  getToken() {
    return this.token;
  }
}

export default new MockAuthService();
