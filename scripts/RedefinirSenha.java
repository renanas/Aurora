import java.io.Console;
import java.nio.CharBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/**
 * Usado só por scripts/aurora-casa-redefinir-senha.ps1: pede a nova senha no terminal (sem mostrar o que é
 * digitado), confere a regra de senha do Aurora e grava no arquivo indicado apenas o hash BCrypt, o mesmo
 * formato que o sistema usa. A senha nunca passa por argumento de linha de comando, arquivo ou log.
 */
public class RedefinirSenha {

    private static final int MIN_LENGTH = 12;   // igual a PasswordPolicy.MIN_LENGTH
    private static final int MAX_BYTES = 72;    // igual a PasswordPolicy.MAX_BYTES (limite do BCrypt)

    public static void main(String[] arguments) throws Exception {
        if (arguments.length != 1) {
            System.err.println("Uso interno: rode scripts\\aurora-casa-redefinir-senha.ps1");
            System.exit(2);
        }
        Console console = System.console();
        if (console == null) {
            System.err.println("Rode o script num terminal do PowerShell (a senha e pedida de forma oculta).");
            System.exit(2);
        }

        char[] firstTyping = console.readPassword("Nova senha (pelo menos %d caracteres): ", MIN_LENGTH);
        char[] secondTyping = console.readPassword("Repita a nova senha: ");
        try {
            if (firstTyping == null || secondTyping == null || !Arrays.equals(firstTyping, secondTyping)) {
                System.err.println("As senhas digitadas nao sao iguais. Nada foi alterado.");
                System.exit(1);
            }
            String password = new String(firstTyping);
            if (password.codePointCount(0, password.length()) < MIN_LENGTH) {
                System.err.println("A senha deve ter pelo menos " + MIN_LENGTH + " caracteres. Nada foi alterado.");
                System.exit(1);
            }
            if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
                System.err.println("A senha e longa demais (no maximo " + MAX_BYTES
                        + " bytes; acentos contam mais de um). Nada foi alterado.");
                System.exit(1);
            }
            String passwordHash = new BCryptPasswordEncoder().encode(CharBuffer.wrap(firstTyping));
            Files.writeString(Path.of(arguments[0]), passwordHash, StandardCharsets.US_ASCII);
        } finally {
            if (firstTyping != null) {
                Arrays.fill(firstTyping, '\0');
            }
            if (secondTyping != null) {
                Arrays.fill(secondTyping, '\0');
            }
        }
    }
}
