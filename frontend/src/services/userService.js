/**
 * User Service - API calls for user management
 */
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

class UserService {
  async #request(path, options = {}) {
    const token = localStorage.getItem('token');

    // --- MOCK MODE: Nếu là token giả nãy mình đặt, trả về dữ liệu mẫu ---
    if (token === 'mock_token_for_dev') {
      console.warn("UserService running in MOCK MODE (UI Standalone)");
      return this.#getMockResponse(path, options);
    }

    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
      ...(token && {
        'Authorization': `Bearer ${token}`
      })
    };

    const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    if (!response.ok) {
      const message = (json && (json.message || json.error)) || `HTTP error! status: ${response.status}`;
      throw new Error(message);
    }
    return json;
  }

  // Dữ liệu mẫu khách hàng để hiển thị UI
  #getMockResponse(path, options) {
    if (path.includes('/api/users') && options.method === 'GET') {
      return { 
        data: [
          { user_id: 'u1', user_name: 'khachhang1', profile: { full_name: 'Nguyễn Văn A', email: 'a@gmail.com', phone: '0981234567', sex: 'male' }, rfid_cards: ['CARD_001'], membership_plan: { status: 'yes' } },
          { user_id: 'u2', user_name: 'khachhang2', profile: { full_name: 'Trần Thị B', email: 'b@gmail.com', phone: '0977665544', sex: 'female' }, rfid_cards: [], membership_plan: { status: 'none' } },
          { user_id: 'u3', user_name: 'khachhang3', profile: { full_name: 'Lê Văn C', email: 'c@gmail.com', phone: '0900112233', sex: 'male' }, rfid_cards: ['RFID_TEST_99'], membership_plan: { status: 'yes' } }
        ]
      };
    }
    return { success: true, message: 'Mock success' };
  }

  // Get all users
  async getUsers() {
    const json = await this.#request(`/api/users`, { method: 'GET' });
    // Backend may return either an array or { success, data }
    if (Array.isArray(json)) return { data: json };
    return json || { data: [] };
  }

  // Create new user
  async createUser(userData) {
    return await this.#request(`/api/users`, { method: 'POST', body: JSON.stringify(userData) });
  }

  // Update user
  async updateUser(userId, userData) {
    return await this.#request(`/api/users/${userId}`, { method: 'PUT', body: JSON.stringify(userData) });
  }

  // Delete user
  async deleteUser(userId) {
    return await this.#request(`/api/users/${userId}`, { method: 'DELETE' });
  }

  // Assign RFID to user
  async assignRfid(userId, rfidData) {
    return await this.#request(`/api/users/${userId}/assign-rfid`, { method: 'POST', body: JSON.stringify(rfidData) });
  }

  // Grant membership to user
  async grantMembership(userId, membershipData) {
    return await this.#request(`/api/users/${userId}/grant-membership`, { method: 'POST', body: JSON.stringify(membershipData) });
  }
}

export default new UserService();
