import SwiftUI

struct LoginView: View {
    @EnvironmentObject private var store: Store
    @State private var address = ""
    @State private var name = ""
    @State private var password = ""
    @State private var busy = false

    var body: some View {
        VStack(spacing: 28) {
            Text("Matinee").font(.system(size: 90, weight: .heavy, design: .serif)).foregroundStyle(gold)
            Text("Use the same username and password as on the website.").foregroundStyle(.secondary)
            TextField("Library address, such as films.example.com", text: $address).keyboardType(.URL).textContentType(.URL)
            TextField("Username", text: $name).textContentType(.username)
            SecureField("Password", text: $password).textContentType(.password)
            if let problem = store.problem { Text(problem).foregroundStyle(.red) }
            Button(busy ? "Logging in…" : "Log in") {
                busy = true
                Task { await store.logIn(address: address, name: name, password: password); busy = false }
            }
            .disabled(busy || address.isEmpty || name.isEmpty || password.isEmpty)
        }
        .autocorrectionDisabled()
        .textInputAutocapitalization(.never)
        .frame(width: 900)
        .onAppear { address = store.address }
    }
}
