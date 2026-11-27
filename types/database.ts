// Supabase TypeScript Database Definitions
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type ProfileMetadata = {
  age?: number
  gender?: string
  preferred_currency?: string
  city?: string
  occupation?: string
  bio?: string
  [key: string]: Json | undefined
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          username: string
          full_name: string
          avatar_url: string | null
          metadata: ProfileMetadata
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          username: string
          full_name: string
          avatar_url?: string | null
          metadata?: ProfileMetadata
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          username?: string
          full_name?: string
          avatar_url?: string | null
          metadata?: ProfileMetadata
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      groups: {
        Row: {
          id: string
          name: string
          description: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          description?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          description?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          id: string
          group_id: string
          user_id: string
          role: "admin" | "member"
          joined_at: string
        }
        Insert: {
          id?: string
          group_id: string
          user_id: string
          role?: "admin" | "member"
          joined_at?: string
        }
        Update: {
          id?: string
          group_id?: string
          user_id?: string
          role?: "admin" | "member"
          joined_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friends: {
        Row: {
          id: string
          user_id_1: string
          user_id_2: string
          status: "pending" | "accepted"
          created_at: string
        }
        Insert: {
          id?: string
          user_id_1: string
          user_id_2: string
          status?: "pending" | "accepted"
          created_at?: string
        }
        Update: {
          id?: string
          user_id_1?: string
          user_id_2?: string
          status?: "pending" | "accepted"
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "friends_user_id_1_fkey"
            columns: ["user_id_1"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friends_user_id_2_fkey"
            columns: ["user_id_2"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          id: string
          group_id: string | null
          description: string
          amount_cents: number
          currency: string
          paid_by: string
          split_type: "EQUAL" | "EXACT" | "PERCENTAGE"
          expense_date: string
          category: string
          created_by: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          group_id?: string | null
          description: string
          amount_cents: number
          currency?: string
          paid_by: string
          split_type?: "EQUAL" | "EXACT" | "PERCENTAGE"
          expense_date?: string
          category?: string
          created_by: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          group_id?: string | null
          description?: string
          amount_cents?: number
          currency?: string
          paid_by?: string
          split_type?: "EQUAL" | "EXACT" | "PERCENTAGE"
          expense_date?: string
          category?: string
          created_by?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_splits: {
        Row: {
          id: string
          expense_id: string
          user_id: string
          amount_owed_cents: number
          split_value: number | null
          created_at: string
        }
        Insert: {
          id?: string
          expense_id: string
          user_id: string
          amount_owed_cents: number
          split_value?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          expense_id?: string
          user_id?: string
          amount_owed_cents?: number
          split_value?: number | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_splits_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_splits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      settlements: {
        Row: {
          id: string
          group_id: string | null
          payer_id: string
          payee_id: string
          amount_cents: number
          currency: string
          settled_at: string
          notes: string | null
          created_by: string
        }
        Insert: {
          id?: string
          group_id?: string | null
          payer_id: string
          payee_id: string
          amount_cents: number
          currency?: string
          settled_at?: string
          notes?: string | null
          created_by: string
        }
        Update: {
          id?: string
          group_id?: string | null
          payer_id?: string
          payee_id?: string
          amount_cents?: number
          currency?: string
          settled_at?: string
          notes?: string | null
          created_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "settlements_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      check_username_available: {
        Args: {
          check_username: string
        }
        Returns: boolean
      }
      find_user_for_invite: {
        Args: {
          identifier: string
        }
        Returns: {
          id: string
          username: string
          full_name: string
          avatar_url: string | null
          metadata: ProfileMetadata
        }[]
      }
      search_users_for_invite: {
        Args: {
          search_query: string
          max_results?: number
        }
        Returns: {
          id: string
          username: string
          full_name: string
          avatar_url: string | null
          metadata: ProfileMetadata
        }[]
      }
      create_expense_atomic: {
        Args: {
          p_group_id: string | null
          p_description: string
          p_amount_cents: number
          p_currency: string
          p_paid_by: string
          p_split_type: "EQUAL" | "EXACT" | "PERCENTAGE"
          p_expense_date: string
          p_category: string
          p_splits: Json
        }
        Returns: string
      }
      update_expense_atomic: {
        Args: {
          p_expense_id: string
          p_description: string
          p_amount_cents: number
          p_currency: string
          p_paid_by: string
          p_split_type: "EQUAL" | "EXACT" | "PERCENTAGE"
          p_expense_date: string
          p_category: string
          p_splits: Json
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
