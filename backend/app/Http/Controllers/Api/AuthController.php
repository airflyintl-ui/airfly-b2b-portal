<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Agent;
use App\Models\SystemSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Throwable;

class AuthController extends Controller
{
    /**
     * Send new registration notification through Brevo.
     * Email failure must never interrupt registration.
     */
    private function sendRegistrationNotification(Agent $agent): void
    {
        try {
            $apiKey = config('services.brevo.api_key');
            $endpoint = config('services.brevo.endpoint');

            if (!$apiKey || !$endpoint) {
                Log::warning('AIRFLY REGISTER: Brevo configuration missing.', [
                    'agent_id' => $agent->id,
                ]);

                return;
            }

            $civilAviationLicense = $agent->civil_aviation_license_no
                ?: 'Not provided';

            $payload = [
                'sender' => [
                    'name' => 'Airfly International',
                    'email' => 'airflyintl@gmail.com',
                ],
                'to' => [
                    [
                        'email' => 'airflyintl@gmail.com',
                        'name' => 'Airfly International',
                    ],
                ],
                'subject' => 'New Agency Registration - Airfly B2B Portal',
                'textContent' =>
                    "A new agency registration has been submitted.\n\n" .
                    "Agency Name: {$agent->agency_name}\n" .
                    "Owner Name: {$agent->owner_name}\n" .
                    "Email: {$agent->email}\n" .
                    "Phone: {$agent->mobile}\n" .
                    "Address: {$agent->address}\n" .
                    "Trade License: {$agent->trade_license}\n" .
                    "Civil Aviation License: {$civilAviationLicense}\n" .
                    "Status: {$agent->status}\n" .
                    "Agent ID: {$agent->id}\n",
            ];

            $response = Http::withHeaders([
                'api-key' => $apiKey,
                'accept' => 'application/json',
                'content-type' => 'application/json',
            ])
                ->timeout(20)
                ->post($endpoint, $payload);

            if (!$response->successful()) {
                Log::error('AIRFLY REGISTER: Brevo notification failed.', [
                    'agent_id' => $agent->id,
                    'status' => $response->status(),
                    'response' => $response->body(),
                ]);
            }
        } catch (Throwable $e) {
            Log::error('AIRFLY REGISTER: Brevo notification exception.', [
                'agent_id' => $agent->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * AGENT REGISTRATION
     */
    public function register(Request $request)
    {
        try {
            Log::info('AIRFLY REGISTER STEP 1: Registration request received.');

            // Read Civil Aviation requirement from Admin settings.
            // Default is ON to preserve the existing requirement.
            $civilAviationRequired = filter_var(
                SystemSetting::getValue('civil_aviation_required', '1'),
                FILTER_VALIDATE_BOOLEAN
            );

            Log::info('AIRFLY REGISTER STEP 2: Civil Aviation setting loaded.', [
                'required' => $civilAviationRequired,
            ]);

            $civilAviationRules = $civilAviationRequired
                ? 'required|string|max:100'
                : 'nullable|string|max:100';

            $validated = $request->validate([
                'agency_name' => 'required|string|max:255',
                'owner_name' => 'required|string|max:255',
                'email' => 'required|email|max:255|unique:agents,email',
                'phone' => 'required|string|max:30',
                'address' => 'required|string|max:1000',
                'trade_license' => 'required|string|max:255|unique:agents,trade_license',
                'civil_aviation_license_no' => $civilAviationRules,
                'password' => 'required|string|min:6|confirmed',
            ]);

            Log::info('AIRFLY REGISTER STEP 3: Validation successful.');

            $civilAviationLicense = isset(
                $validated['civil_aviation_license_no']
            )
                ? trim($validated['civil_aviation_license_no'])
                : null;

            if ($civilAviationLicense === '') {
                $civilAviationLicense = null;
            }

            $agent = Agent::create([
                'agency_name' => trim($validated['agency_name']),
                'owner_name' => trim($validated['owner_name']),
                'email' => strtolower(trim($validated['email'])),
                'mobile' => trim($validated['phone']),
                'address' => trim($validated['address']),
                'trade_license' => trim($validated['trade_license']),

                'civil_aviation_license_no' => $civilAviationLicense,
                'civil_aviation_agency_name' => $civilAviationLicense
                    ? trim($validated['agency_name'])
                    : null,
                'civil_aviation_verified' => false,
                'civil_aviation_verified_at' => null,
                'civil_aviation_required' => $civilAviationRequired,

                'password' => Hash::make($validated['password']),
                'wallet' => 0.00,
                'status' => 'pending',
            ]);

            Log::info('AIRFLY REGISTER STEP 4: Agent created successfully.', [
                'agent_id' => $agent->id,
                'status' => $agent->status,
            ]);

            // Notify Airfly through Brevo.
            $this->sendRegistrationNotification($agent);

            Log::info('AIRFLY REGISTER STEP 5: Registration completed.', [
                'agent_id' => $agent->id,
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Registration submitted successfully. Please wait for admin approval.',
                'agent' => $agent,
            ], 201);

        } catch (ValidationException $e) {
            Log::warning('AIRFLY REGISTER: Validation failed.', [
                'errors' => $e->errors(),
            ]);

            throw $e;

        } catch (Throwable $e) {
            error_log('AIRFLY REGISTER ERROR: ' . $e->getMessage());

            Log::error('AIRFLY REGISTER: Registration failed.', [
                'error' => $e->getMessage(),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Registration failed. Please try again later.',
            ], 500);
        }
    }

    /**
     * AGENT LOGIN
     * Only Admin-approved agents can log in.
     */
    public function login(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required|string',
        ]);

        $agent = Agent::where('email', $request->email)->first();

        if (!$agent || !Hash::check($request->password, $agent->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid email or password.',
            ], 401);
        }

        if ($agent->status !== 'approved') {
            return response()->json([
                'success' => false,
                'message' => 'Your account is pending admin approval.',
                'status' => $agent->status,
            ], 403);
        }

        // Remove previous tokens before creating a new login token.
        $agent->tokens()->delete();

        $token = $agent->createToken('agent-token')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Login successful.',
            'token' => $token,
            'agent' => $agent,
        ]);
    }

    /**
     * AGENT LOGOUT
     */
    public function logout(Request $request)
    {
        $agent = $request->user();

        if ($agent && $agent->currentAccessToken()) {
            $agent->currentAccessToken()->delete();
        }

        return response()->json([
            'success' => true,
            'message' => 'Logged out successfully.',
        ]);
    }
}
